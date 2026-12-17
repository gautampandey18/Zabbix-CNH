import { TOPICS, validateStatusChange, type Incident, type IncidentStatus } from '@zabbix-cnh/contracts';
import {
  addTimeline,
  badRequest,
  conflict,
  forbidden,
  getIncident,
  notFound,
  publishRealtime,
  withTx,
  type TenantContext,
} from '@zabbix-cnh/server-common';
import { MESSAGES } from '@/constants';
import { audit } from '@/core/audit/audit.service';
import type pg from 'pg';

export interface IncidentPatch {
  version?: unknown;
  status?: IncidentStatus;
  assignee?: unknown;
  rootCauseId?: unknown;
  resolutionNote?: unknown;
  acceptActiveProblems?: unknown;
  reopenReason?: unknown;
}

const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Collects SET clauses and positional args for one UPDATE. */
class UpdateBuilder {
  sets: string[] = ['updated_at = now()', 'version = version + 1'];
  args: unknown[];
  constructor(id: string) {
    this.args = [id];
  }
  set(column: string, value: unknown) {
    this.args.push(value);
    this.sets.push(`${column} = $${this.args.length}`);
  }
  raw(sql: string) {
    this.sets.push(sql);
  }
}

async function applyStatusChange(
  c: pg.PoolClient,
  t: TenantContext,
  cur: Incident,
  body: IncidentPatch,
  u: UpdateBuilder,
) {
  const to = body.status!;
  const errors = validateStatusChange({
    from: cur.status,
    to,
    rootCauseId: body.rootCauseId,
    resolutionNote: body.resolutionNote,
    acceptActiveProblems: body.acceptActiveProblems,
    activeProblemCount: cur.activeProblemCount,
    reopenReason: body.reopenReason,
    resolvedAt: cur.resolvedAt,
  });
  if (Object.keys(errors).length) throw badRequest(errors);
  u.set('status', to);

  if (to === 'resolved') {
    const note = String(body.resolutionNote).trim();
    u.raw('resolved_at = now()');
    u.set('root_cause_id', body.rootCauseId);
    u.set('resolution_note', note);
    await addTimeline(cur.id, 'status', `Resolved: ${note}`, t.user.name, c);
    if (body.rootCauseId !== 'other') {
      await c.query(
        `INSERT INTO rca_feedback (incident_id, candidate_id, verdict, user_id) VALUES ($1,$2,'confirmed',$3)`,
        [cur.id, body.rootCauseId, t.user.id],
      );
    }
  } else if (cur.status === 'resolved') {
    u.raw('resolved_at = NULL');
    u.raw('root_cause_id = NULL');
    u.raw('resolution_note = NULL');
    u.raw('last_activity_at = now()');
    await addTimeline(cur.id, 'status', `Reopened: ${String(body.reopenReason).trim()}`, t.user.name, c);
  } else {
    await addTimeline(cur.id, 'status', `Status changed ${label(cur.status)} → ${label(to)}`, t.user.name, c);
  }
}

async function applyAssignee(c: pg.PoolClient, t: TenantContext, cur: Incident, body: IncidentPatch, u: UpdateBuilder) {
  const assignee = typeof body.assignee === 'string' ? body.assignee.trim() : '';
  if (assignee) {
    const { rowCount } = await c.query(
      `SELECT 1 FROM user_tenant_roles WHERE tenant_id = $1 AND display_name = $2
          AND role IN ('operator','engineer','tenant_admin','platform_admin') LIMIT 1`,
      [t.tenantId, assignee],
    );
    if (!rowCount) throw badRequest({ assignee: 'User not found in this tenant.' });
  }
  if ((cur.assignee ?? '') === assignee) return;
  u.set('assignee', assignee || null);
  await addTimeline(cur.id, 'status', assignee ? `Assigned to ${assignee}` : 'Unassigned', t.user.name, c);
}

/** Status / assignee change with optimistic concurrency – 409 when `version` is stale. */
export async function updateIncident(t: TenantContext, id: string, body: IncidentPatch): Promise<Incident> {
  if (typeof body.version !== 'number') throw badRequest({ version: 'version is required' });
  const wantsStatus = body.status !== undefined;
  const wantsAssign = body.assignee !== undefined;
  if (!wantsStatus && !wantsAssign) throw badRequest({ status: MESSAGES.NOTHING_TO_UPDATE });
  if (wantsAssign && !t.can('incidents:assign')) throw forbidden(MESSAGES.CANNOT_ASSIGN);

  const updated = await withTx(async (c) => {
    const cur = await getIncident(id, t.tenantId, c);
    if (!cur) throw notFound(MESSAGES.INCIDENT_NOT_FOUND);
    if (cur.version !== body.version) {
      const { rows } = await c.query<{ author: string | null }>(
        'SELECT author FROM incident_timeline WHERE incident_id = $1 ORDER BY at DESC, id DESC LIMIT 1',
        [id],
      );
      throw conflict(`${rows[0]?.author ?? 'Someone'} changed this incident. Reload to see the latest version.`);
    }
    const u = new UpdateBuilder(id);
    if (wantsStatus && body.status !== cur.status) await applyStatusChange(c, t, cur, body, u);
    if (wantsAssign) await applyAssignee(c, t, cur, body, u);
    await c.query(`UPDATE incidents SET ${u.sets.join(', ')} WHERE id = $1`, u.args);
    return (await getIncident(id, t.tenantId, c))!;
  });

  await publishRealtime(TOPICS.incidents, { type: 'incident.updated', tenantId: t.tenantId, payload: updated }).catch(
    () => undefined,
  );
  audit(t, wantsStatus ? 'incident.status' : 'incident.assign', id, { status: body.status, assignee: body.assignee });
  return updated;
}
