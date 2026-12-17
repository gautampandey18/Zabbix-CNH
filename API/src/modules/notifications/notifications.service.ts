import { db, type TenantContext } from '@zabbix-cnh/server-common';
import type { NotificationItem } from '@zabbix-cnh/contracts';
import { NOTIFICATIONS } from '@/constants';
import { severityName } from '@/modules/notifications/severity';

/**
 * Recent events for the notifications bell (last 24 h): new problems of Average severity and above,
 * incidents opened by the correlation engine, and root-cause results – each only if the role may see it.
 * The portal adds live items from the WebSocket stream and tracks read state per user in the browser.
 */
export async function recentNotifications(t: TenantContext): Promise<NotificationItem[]> {
  const window = String(NOTIFICATIONS.WINDOW_HOURS);
  const jobs: Promise<NotificationItem[]>[] = [
    db()
      .query<{ id: string; host_id: string; host_name: string; name: string; severity: number; started_at: Date }>(
        `SELECT id, host_id, host_name, name, severity, started_at FROM problems
          WHERE tenant_id = $1 AND severity >= $2 AND started_at > now() - ($3 || ' hours')::interval
          ORDER BY started_at DESC LIMIT $4`,
        [t.tenantId, NOTIFICATIONS.MIN_PROBLEM_SEVERITY, window, NOTIFICATIONS.LIMIT],
      )
      .then((r) =>
        r.rows.map((p) => ({
          id: `problem:${p.id}`,
          kind: 'problem' as const,
          severity: p.severity,
          title: `${severityName(p.severity)}: ${p.name}`,
          subtitle: p.host_name,
          at: p.started_at.toISOString(),
          target: { type: 'host' as const, id: p.host_id },
        })),
      ),
  ];
  if (t.can('incidents:read')) {
    jobs.push(
      db()
        .query<{ id: string; title: string; severity: number; created_at: Date }>(
          `SELECT id, title, severity, created_at FROM incidents
            WHERE tenant_id = $1 AND created_at > now() - ($2 || ' hours')::interval
            ORDER BY created_at DESC LIMIT $3`,
          [t.tenantId, window, NOTIFICATIONS.LIMIT],
        )
        .then((r) =>
          r.rows.map((i) => ({
            id: `incident:${i.id}`,
            kind: 'incident' as const,
            severity: i.severity,
            title: `Incident ${i.id} opened by the correlation engine`,
            subtitle: i.title,
            at: i.created_at.toISOString(),
            target: { type: 'incident' as const, id: i.id },
          })),
        ),
    );
  }
  if (t.can('rca:read')) {
    jobs.push(
      db()
        .query<{ incident_id: string; text: string; at: Date; severity: number }>(
          `SELECT tl.incident_id, tl.text, tl.at, i.severity FROM incident_timeline tl JOIN incidents i ON i.id = tl.incident_id
            WHERE i.tenant_id = $1 AND tl.kind = 'rca' AND tl.at > now() - ($2 || ' hours')::interval
            ORDER BY tl.at DESC LIMIT $3`,
          [t.tenantId, window, NOTIFICATIONS.LIMIT],
        )
        .then((r) =>
          r.rows.map((x) => ({
            id: `rca:${x.incident_id}:${x.at.getTime()}`,
            kind: 'rca' as const,
            severity: x.severity,
            title: `Root cause ready for ${x.incident_id}`,
            subtitle: x.text.replace(/^Root-cause analysis:\s*/i, ''),
            at: x.at.toISOString(),
            target: { type: 'rca' as const, id: x.incident_id },
          })),
        ),
    );
  }
  const all = (await Promise.all(jobs)).flat();
  return all.sort((a, b) => b.at.localeCompare(a.at)).slice(0, NOTIFICATIONS.LIMIT);
}
