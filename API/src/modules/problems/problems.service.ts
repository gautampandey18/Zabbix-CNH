import { TOPICS, isZabbixProblem, validateAck, type Problem } from '@zabbix-cnh/contracts';
import {
  addTimeline,
  badRequest,
  conflict,
  db,
  listActiveProblems,
  notFound,
  publishRealtime,
  rowToProblem,
  type ProblemRow,
  type TenantContext,
} from '@zabbix-cnh/server-common';
import { MESSAGES, PORTAL_SIGNATURE, ZABBIX_ACK_ACTION } from '@/constants';
import { audit } from '@/core/audit/audit.service';
import { zabbixCall } from '@/core/zabbix/zabbix.client';

export interface ProblemQuery {
  minSeverity?: number;
  hostId?: string;
  unacknowledged?: boolean;
}

export const listProblems = (tenantId: string, q: ProblemQuery): Promise<Problem[]> => listActiveProblems(tenantId, q);

export function ackActionMask(close: boolean): number {
  return ZABBIX_ACK_ACTION.ACKNOWLEDGE | ZABBIX_ACK_ACTION.ADD_MESSAGE | (close ? ZABBIX_ACK_ACTION.CLOSE : 0);
}

/** Validate → acknowledge in Zabbix → store → push live update → audit. */
export async function acknowledgeProblem(
  t: TenantContext,
  problemId: string,
  body: { message?: string; close?: boolean },
): Promise<void> {
  const errors = validateAck(body);
  if (Object.keys(errors).length) throw badRequest(errors);

  const { rows } = await db().query<ProblemRow>('SELECT * FROM problems WHERE id = $1 AND tenant_id = $2', [
    problemId,
    t.tenantId,
  ]);
  const row = rows[0];
  if (!row || row.resolved_at) throw notFound(MESSAGES.PROBLEM_NOT_FOUND);
  if (row.acknowledged) throw conflict(MESSAGES.ALREADY_ACKNOWLEDGED);

  const message = body.message!.trim();
  // Anomaly problems come from AIOps, not Zabbix: there is no Zabbix event to acknowledge.
  if (isZabbixProblem(row.id))
    await zabbixCall('event.acknowledge', {
      eventids: [row.id],
      action: ackActionMask(!!body.close),
      message: `${message} — ${t.user.name} ${PORTAL_SIGNATURE}`,
    });

  await db().query('UPDATE problems SET acknowledged = true WHERE id = $1', [row.id]);
  if (row.incident_id)
    await addTimeline(row.incident_id, 'comment', `Acknowledged “${row.name}”: ${message}`, t.user.name);

  const payload = rowToProblem({ ...row, acknowledged: true });
  await publishRealtime(TOPICS.problems, { type: 'problem.updated', tenantId: t.tenantId, payload }).catch(
    () => undefined,
  );
  audit(t, 'problem.ack', row.id, { close: !!body.close });
}
