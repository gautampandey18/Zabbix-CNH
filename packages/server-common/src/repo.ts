import type { Incident, IncidentDetail, Problem, RootCauseAnalysis, TimelineEvent } from '@zabbix-cnh/contracts';
import { db } from './db.js';
import type pg from 'pg';

/* Row mappers + queries shared by the API and the AIOps engine. */

type Q = Pick<pg.Pool, 'query'> | pg.PoolClient;

export interface ProblemRow {
  id: string;
  tenant_id: string;
  host_id: string;
  host_name: string;
  name: string;
  severity: number;
  service: string | null;
  tags: Record<string, string>;
  started_at: Date;
  resolved_at: Date | null;
  acknowledged: boolean;
  incident_id: string | null;
}
export interface IncidentRow {
  id: string;
  tenant_id: string;
  title: string;
  summary: string;
  severity: number;
  status: Incident['status'];
  assignee: string | null;
  services: string[];
  correlation_score: number;
  created_at: Date;
  updated_at: Date;
  last_activity_at: Date;
  resolved_at: Date | null;
  root_cause_id: string | null;
  resolution_note: string | null;
  version: number;
  problem_count?: string;
  active_count?: string;
}

export const rowToProblem = (r: ProblemRow): Problem => ({
  id: r.id,
  eventId: r.id,
  hostId: r.host_id,
  hostName: r.host_name,
  name: r.name,
  severity: r.severity as Problem['severity'],
  startedAt: r.started_at.toISOString(),
  resolvedAt: r.resolved_at?.toISOString(),
  acknowledged: r.acknowledged,
  tags: r.tags ?? {},
  service: r.service ?? undefined,
  incidentId: r.incident_id ?? undefined,
});

export const rowToIncident = (r: IncidentRow): Incident => ({
  id: r.id,
  tenantId: r.tenant_id,
  title: r.title,
  severity: r.severity as Incident['severity'],
  status: r.status,
  createdAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
  assignee: r.assignee ?? undefined,
  affectedServices: r.services,
  correlatedProblemCount: Number(r.problem_count ?? 0),
  activeProblemCount: Number(r.active_count ?? 0),
  correlationScore: Number(r.correlation_score),
  version: r.version,
  resolvedAt: r.resolved_at?.toISOString(),
});

const INCIDENT_SELECT = `
  SELECT i.*,
         (SELECT count(*) FROM problems p WHERE p.incident_id = i.id) AS problem_count,
         (SELECT count(*) FROM problems p WHERE p.incident_id = i.id AND p.resolved_at IS NULL) AS active_count
    FROM incidents i`;

export async function getIncident(id: string, tenantId: string, q: Q = db()): Promise<Incident | null> {
  const { rows } = await q.query<IncidentRow>(`${INCIDENT_SELECT} WHERE i.id = $1 AND i.tenant_id = $2`, [
    id,
    tenantId,
  ]);
  return rows[0] ? rowToIncident(rows[0]) : null;
}

export async function getIncidentDetail(id: string, tenantId: string, q: Q = db()): Promise<IncidentDetail | null> {
  const { rows } = await q.query<IncidentRow>(`${INCIDENT_SELECT} WHERE i.id = $1 AND i.tenant_id = $2`, [
    id,
    tenantId,
  ]);
  const r = rows[0];
  if (!r) return null;
  const [problems, timeline] = await Promise.all([getIncidentProblems(id, q), getTimeline(id, q)]);
  return {
    ...rowToIncident(r),
    summary: r.summary,
    problems,
    timeline,
    rootCauseId: r.root_cause_id ?? undefined,
    resolutionNote: r.resolution_note ?? undefined,
  };
}

export async function listIncidents(
  tenantId: string,
  opts: { status?: string; minSeverity?: number },
  q: Q = db(),
): Promise<Incident[]> {
  const where = ['i.tenant_id = $1'];
  const args: unknown[] = [tenantId];
  if (opts.status === 'active' || !opts.status) where.push("i.status <> 'resolved'");
  else {
    args.push(opts.status);
    where.push(`i.status = $${args.length}`);
  }
  if (opts.minSeverity) {
    args.push(opts.minSeverity);
    where.push(`i.severity >= $${args.length}`);
  }
  const { rows } = await q.query<IncidentRow>(
    `${INCIDENT_SELECT} WHERE ${where.join(' AND ')} ORDER BY i.severity DESC, i.created_at DESC LIMIT 500`,
    args,
  );
  return rows.map(rowToIncident);
}

export async function getIncidentProblems(incidentId: string, q: Q = db()): Promise<Problem[]> {
  const { rows } = await q.query<ProblemRow>('SELECT * FROM problems WHERE incident_id = $1 ORDER BY started_at', [
    incidentId,
  ]);
  return rows.map(rowToProblem);
}

export async function getTimeline(incidentId: string, q: Q = db()): Promise<TimelineEvent[]> {
  const { rows } = await q.query<{ at: Date; kind: TimelineEvent['kind']; text: string; author: string | null }>(
    'SELECT at, kind, text, author FROM incident_timeline WHERE incident_id = $1 ORDER BY at, id',
    [incidentId],
  );
  return rows.map((r) => ({ at: r.at.toISOString(), kind: r.kind, text: r.text, author: r.author ?? undefined }));
}

export async function addTimeline(
  incidentId: string,
  kind: TimelineEvent['kind'],
  text: string,
  author: string | null,
  q: Q = db(),
) {
  await q.query('INSERT INTO incident_timeline (incident_id, kind, text, author) VALUES ($1,$2,$3,$4)', [
    incidentId,
    kind,
    text,
    author,
  ]);
}

export async function getRca(incidentId: string, q: Q = db()): Promise<RootCauseAnalysis | null> {
  const { rows } = await q.query<{
    generated_at: Date;
    model_version: string;
    candidates: RootCauseAnalysis['candidates'];
  }>('SELECT generated_at, model_version, candidates FROM rca WHERE incident_id = $1', [incidentId]);
  const r = rows[0];
  return r
    ? { incidentId, generatedAt: r.generated_at.toISOString(), modelVersion: r.model_version, candidates: r.candidates }
    : null;
}

export async function saveRca(a: RootCauseAnalysis, q: Q = db()) {
  await q.query(
    `INSERT INTO rca (incident_id, generated_at, model_version, candidates) VALUES ($1,$2,$3,$4)
     ON CONFLICT (incident_id) DO UPDATE SET generated_at = EXCLUDED.generated_at, model_version = EXCLUDED.model_version, candidates = EXCLUDED.candidates`,
    [a.incidentId, a.generatedAt, a.modelVersion, JSON.stringify(a.candidates)],
  );
}

export async function listActiveProblems(
  tenantId: string,
  opts: { minSeverity?: number; hostId?: string; unacknowledged?: boolean },
  q: Q = db(),
): Promise<Problem[]> {
  const where = ['tenant_id = $1', 'resolved_at IS NULL'];
  const args: unknown[] = [tenantId];
  if (opts.minSeverity !== undefined) {
    args.push(opts.minSeverity);
    where.push(`severity >= $${args.length}`);
  }
  if (opts.hostId) {
    args.push(opts.hostId);
    where.push(`host_id = $${args.length}`);
  }
  if (opts.unacknowledged) where.push('acknowledged = false');
  const { rows } = await q.query<ProblemRow>(
    `SELECT * FROM problems WHERE ${where.join(' AND ')} ORDER BY severity DESC, started_at DESC LIMIT 1000`,
    args,
  );
  return rows.map(rowToProblem);
}

export async function activeProblemCounts(
  tenantId: string,
  q: Q = db(),
): Promise<{ total: number; bySeverity: Record<number, number> }> {
  const { rows } = await q.query<{ severity: number; n: string }>(
    'SELECT severity, count(*) AS n FROM problems WHERE tenant_id = $1 AND resolved_at IS NULL GROUP BY severity',
    [tenantId],
  );
  const bySeverity: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  rows.forEach((r) => {
    bySeverity[r.severity] = Number(r.n);
  });
  return { total: Object.values(bySeverity).reduce((a, b) => a + b, 0), bySeverity };
}

/** Escape LIKE wildcards so user text is matched literally. */
export const likePattern = (q: string): string => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export async function searchActiveProblems(
  tenantId: string,
  query: string,
  limit: number,
  q: Q = db(),
): Promise<Problem[]> {
  const { rows } = await q.query<ProblemRow>(
    `SELECT * FROM problems
      WHERE tenant_id = $1 AND resolved_at IS NULL AND (name ILIKE $2 OR host_name ILIKE $2 OR coalesce(service, '') ILIKE $2)
      ORDER BY severity DESC, started_at DESC LIMIT $3`,
    [tenantId, likePattern(query), limit],
  );
  return rows.map(rowToProblem);
}

/** Incidents of any status matching id, title or service; open ones first. */
export async function searchIncidents(
  tenantId: string,
  query: string,
  limit: number,
  q: Q = db(),
): Promise<Incident[]> {
  const { rows } = await q.query<IncidentRow>(
    `${INCIDENT_SELECT}
      WHERE i.tenant_id = $1 AND (i.id ILIKE $2 OR i.title ILIKE $2 OR array_to_string(i.services, ' ') ILIKE $2)
      ORDER BY (i.status = 'resolved'), i.severity DESC, i.created_at DESC LIMIT $3`,
    [tenantId, likePattern(query), limit],
  );
  return rows.map(rowToIncident);
}

export async function incidentStatusCounts(tenantId: string, q: Q = db()): Promise<Record<Incident['status'], number>> {
  const { rows } = await q.query<{ status: Incident['status']; n: string }>(
    'SELECT status, count(*) AS n FROM incidents WHERE tenant_id = $1 GROUP BY status',
    [tenantId],
  );
  const out: Record<Incident['status'], number> = { open: 0, investigating: 0, mitigated: 0, resolved: 0 };
  rows.forEach((r) => {
    out[r.status] = Number(r.n);
  });
  return out;
}
