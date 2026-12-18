import {
  CORRELATION,
  correlate,
  incidentSummary,
  incidentTitle,
  nextCorrelationScore,
  tenantForGroups,
  toProblem,
  type GroupTenantMap,
  type OpenIncident,
} from '@zabbix-cnh/aiops-core';
import {
  addTimeline,
  db,
  getIncident,
  getIncidentProblems,
  rowToProblem,
  withTx,
  type ProblemRow,
} from '@zabbix-cnh/server-common';
import type { Incident, Problem, RealtimeMessage, ZabbixStreamEvent } from '@zabbix-cnh/contracts';
import { ENGINE } from './constants/engine.constants.js';
import type pg from 'pg';

/** Output of processing one raw event: realtime messages to publish + incidents needing RCA. */
export interface PipelineResult {
  messages: RealtimeMessage[];
  rcaIncidents: string[];
  tenantId?: string;
}

let groupMap: { map: GroupTenantMap; loadedAt: number } | null = null;

export async function loadGroupMap(force = false): Promise<GroupTenantMap> {
  if (!force && groupMap && Date.now() - groupMap.loadedAt < ENGINE.GROUP_MAP_TTL_MS) return groupMap.map;
  const { rows } = await db().query<{ group_name: string; tenant_id: string }>(
    'SELECT group_name, tenant_id FROM tenant_host_groups',
  );
  groupMap = { map: new Map(rows.map((r) => [r.group_name, r.tenant_id])), loadedAt: Date.now() };
  return groupMap.map;
}

async function openIncidents(c: pg.PoolClient, tenantId: string): Promise<OpenIncident[]> {
  const { rows } = await c.query<{ id: string; last_activity_at: Date }>(
    `SELECT id, last_activity_at FROM incidents
      WHERE tenant_id = $1 AND status <> 'resolved' AND last_activity_at > now() - ($2 || ' milliseconds')::interval`,
    [tenantId, String(CORRELATION.windowMs)],
  );
  if (!rows.length) return [];
  const { rows: probs } = await c.query<ProblemRow>('SELECT * FROM problems WHERE incident_id = ANY($1)', [
    rows.map((r) => r.id),
  ]);
  return rows.map((r) => ({
    id: r.id,
    lastActivityAt: r.last_activity_at.toISOString(),
    problems: probs.filter((p) => p.incident_id === r.id).map(rowToProblem),
  }));
}

async function refreshSummary(c: pg.PoolClient, incidentId: string) {
  const ps = await getIncidentProblems(incidentId, c);
  await c.query('UPDATE incidents SET summary = $2 WHERE id = $1', [incidentId, incidentSummary(ps)]);
}

/** Store → correlate → incident. Used for Zabbix problems and for AIOps-raised (anomaly) problems. */
export async function ingestProblem(p: Problem, tenantId: string): Promise<PipelineResult> {
  return withTx(async (c) => {
    const ins = await c.query(
      `INSERT INTO problems (id, tenant_id, host_id, host_name, name, severity, service, tags, started_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING`,
      [p.id, tenantId, p.hostId, p.hostName, p.name, p.severity, p.service, JSON.stringify(p.tags), p.startedAt],
    );
    if (ins.rowCount === 0) return { messages: [], rcaIncidents: [], tenantId }; // replayed message – idempotent

    const decision = correlate(p, await openIncidents(c, tenantId));
    let incidentId: string | undefined;
    let created = false;

    if (decision.action === 'create') {
      const { rows } = await c.query<{ id: string }>(
        `INSERT INTO incidents (tenant_id, title, severity, services, correlation_score)
         VALUES ($1,$2,$3,$4,1) RETURNING id`,
        [tenantId, incidentTitle(p), p.severity, p.service ? [p.service] : []],
      );
      incidentId = rows[0].id;
      created = true;
      await addTimeline(
        incidentId,
        'problem',
        `First problem detected: ${p.name} on ${p.hostName}`,
        ENGINE.SYSTEM_AUTHOR,
        c,
      );
    } else if (decision.action === 'attach') {
      incidentId = decision.incidentId;
      const cur = await c.query<{ correlation_score: number; n: string }>(
        `SELECT i.correlation_score, (SELECT count(*) FROM problems WHERE incident_id = i.id) AS n FROM incidents i WHERE id = $1`,
        [incidentId],
      );
      const score = nextCorrelationScore(Number(cur.rows[0].correlation_score), Number(cur.rows[0].n), decision.score);
      await c.query(
        `UPDATE incidents SET severity = GREATEST(severity, $2),
                services = (SELECT array_agg(DISTINCT s) FROM unnest(services || $3::text[]) s),
                correlation_score = $4, last_activity_at = now(), updated_at = now(), version = version + 1
          WHERE id = $1`,
        [incidentId, p.severity, p.service ? [p.service] : [], score],
      );
      await addTimeline(
        incidentId,
        'problem',
        `Correlated: ${p.name} on ${p.hostName} (${decision.reasons.join(', ')}; score ${decision.score.toFixed(2)})`,
        ENGINE.SYSTEM_AUTHOR,
        c,
      );
    }

    if (incidentId) {
      await c.query('UPDATE problems SET incident_id = $2 WHERE id = $1', [p.id, incidentId]);
      await refreshSummary(c, incidentId);
    }
    const problem: Problem = { ...p, incidentId };
    const messages: RealtimeMessage[] = [{ type: 'problem.created', tenantId, payload: problem }];
    if (incidentId) {
      const inc = (await getIncident(incidentId, tenantId, c)) as Incident;
      messages.push({ type: created ? 'incident.created' : 'incident.updated', tenantId, payload: inc });
    }
    return { messages, rcaIncidents: incidentId ? [incidentId] : [], tenantId };
  });
}

export async function resolveProblem(
  problemId: string,
  resolvedAt: string,
  tenantId: string,
  author: string = ENGINE.ZABBIX_AUTHOR,
): Promise<PipelineResult> {
  return withTx(async (c) => {
    const { rows } = await c.query<{ incident_id: string | null; name: string; host_name: string }>(
      'UPDATE problems SET resolved_at = $2 WHERE id = $1 AND resolved_at IS NULL RETURNING incident_id, name, host_name',
      [problemId, resolvedAt],
    );
    if (!rows.length) return { messages: [], rcaIncidents: [], tenantId };
    const messages: RealtimeMessage[] = [
      { type: 'problem.resolved', tenantId, payload: { id: problemId, resolvedAt } },
    ];
    const incidentId = rows[0].incident_id;
    if (incidentId) {
      await c.query(
        'UPDATE incidents SET updated_at = now(), last_activity_at = now(), version = version + 1 WHERE id = $1',
        [incidentId],
      );
      await addTimeline(
        incidentId,
        'problem',
        `Recovered${author === ENGINE.ZABBIX_AUTHOR ? ' in Zabbix' : ''}: ${rows[0].name} on ${rows[0].host_name}`,
        author,
        c,
      );
      const inc = await getIncident(incidentId, tenantId, c);
      if (inc) messages.push({ type: 'incident.updated', tenantId, payload: inc });
      // Incidents are resolved by people (root cause + note), never automatically.
    }
    return { messages, rcaIncidents: [], tenantId };
  });
}

export async function processEvent(e: ZabbixStreamEvent): Promise<PipelineResult | null> {
  const tenantId = tenantForGroups(e.groups ?? [], await loadGroupMap());
  if (!tenantId) return null; // host group not mapped to any tenant
  return e.value === 1
    ? ingestProblem(toProblem(e), tenantId)
    : resolveProblem(String(e.p_eventid ?? e.eventid), new Date(e.clock * 1000).toISOString(), tenantId);
}
