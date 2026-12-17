import { TOPICS, validateComment, type Incident, type IncidentDetail } from '@zabbix-cnh/contracts';
import {
  addTimeline,
  badRequest,
  db,
  getIncident,
  getIncidentDetail,
  listIncidents,
  notFound,
  publishRealtime,
  type TenantContext,
} from '@zabbix-cnh/server-common';
import { DEFAULT_INCIDENT_STATUS, INCIDENT_STATUS_FILTERS, MESSAGES } from '@/constants';
import { audit } from '@/core/audit/audit.service';

export function normaliseStatusFilter(status: string | null): string {
  return (INCIDENT_STATUS_FILTERS as readonly string[]).includes(status ?? '') ? status! : DEFAULT_INCIDENT_STATUS;
}

export const findIncidents = (tenantId: string, status: string | null, minSeverity?: number): Promise<Incident[]> =>
  listIncidents(tenantId, { status: normaliseStatusFilter(status), minSeverity });

export async function requireIncident(t: TenantContext, id: string): Promise<Incident> {
  const incident = await getIncident(id, t.tenantId);
  if (!incident) throw notFound(MESSAGES.INCIDENT_NOT_FOUND);
  return incident;
}

/** Users this tenant can assign incidents to (Operator and above). */
export async function listAssignees(tenantId: string): Promise<string[]> {
  const { rows } = await db().query<{ display_name: string }>(
    `SELECT DISTINCT display_name FROM user_tenant_roles
      WHERE tenant_id = $1 AND display_name IS NOT NULL
        AND role IN ('operator','engineer','tenant_admin','platform_admin')
      ORDER BY display_name`,
    [tenantId],
  );
  return rows.map((r) => r.display_name);
}

export async function getIncidentWithAssignees(
  t: TenantContext,
  id: string,
): Promise<IncidentDetail & { assignees: string[] }> {
  const detail = await getIncidentDetail(id, t.tenantId);
  if (!detail) throw notFound(MESSAGES.INCIDENT_NOT_FOUND);
  const assignees = t.can('incidents:assign') ? await listAssignees(t.tenantId) : [];
  return { ...detail, assignees };
}

/** Comments are stored and rendered as plain text. */
export async function addComment(t: TenantContext, id: string, body: { text?: string }): Promise<void> {
  const errors = validateComment(body);
  if (Object.keys(errors).length) throw badRequest(errors);
  const incident = await requireIncident(t, id);
  await addTimeline(incident.id, 'comment', body.text!.trim(), t.user.name);
  await db().query('UPDATE incidents SET updated_at = now(), last_activity_at = now() WHERE id = $1', [incident.id]);
  await publishRealtime(TOPICS.incidents, { type: 'incident.updated', tenantId: t.tenantId, payload: incident }).catch(
    () => undefined,
  );
  audit(t, 'incident.comment', incident.id);
}
