import { useEffect } from 'react';
import type { NotificationItem } from '@zabbix-cnh/contracts';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectActiveTenantId, selectPermissions } from '@/store/tenantSlice';
import { realtimeStatusChanged, toastShown } from '@/store/uiSlice';
import { notificationAdded } from '@/store/notificationsSlice';
import { api } from '@/services/api/api';
import { realtime } from '@/services/realtime/realtime';
import type { RealtimeMessage, Severity } from '@/types/domain';
import { severityLabel } from '@/utils/format';
import { UI } from '@/constants';

/** Problems below Average stay out of the bell (same rule as GET /api/notifications). */
const MIN_NOTIFY_SEVERITY = 3;

/** Live message → bell item (null when it is not worth a notification). Exported for tests. */
export function toNotification(msg: RealtimeMessage): NotificationItem | null {
  if (msg.type === 'problem.created' && msg.payload.severity >= MIN_NOTIFY_SEVERITY) {
    const p = msg.payload;
    return {
      id: `problem:${p.id}`,
      kind: 'problem',
      severity: p.severity,
      title: `${severityLabel[p.severity as Severity]}: ${p.name}`,
      subtitle: p.hostName,
      at: p.startedAt,
      target: { type: 'host', id: p.hostId },
    };
  }
  if (msg.type === 'incident.created') {
    const i = msg.payload;
    return {
      id: `incident:${i.id}`,
      kind: 'incident',
      severity: i.severity,
      title: `Incident ${i.id} opened by the correlation engine`,
      subtitle: i.title,
      at: i.createdAt,
      target: { type: 'incident', id: i.id },
    };
  }
  if (msg.type === 'rca.updated' && msg.payload.candidates.length) {
    const a = msg.payload;
    const top = a.candidates[0];
    return {
      id: `rca:${a.incidentId}:${Date.parse(a.generatedAt)}`,
      kind: 'rca',
      severity: 3,
      title: `Root cause ready for ${a.incidentId}`,
      subtitle: `top hypothesis ${top.entity} (${Math.round(top.confidence * 100)}%)`,
      at: a.generatedAt,
      target: { type: 'rca', id: a.incidentId },
    };
  }
  return null;
}

/**
 * Starts the socket once a tenant is known, follows tenant switches, refetches on resync,
 * and feeds the notifications bell (+ a toast for new High/Disaster problems).
 */
export function RealtimeBridge() {
  const dispatch = useAppDispatch();
  const tenantId = useAppSelector(selectActiveTenantId);
  const perms = useAppSelector(selectPermissions);
  const canIncidents = perms.has('incidents:read');
  const canRca = perms.has('rca:read');

  useEffect(() => {
    const offStatus = realtime.onStatus((s) => dispatch(realtimeStatusChanged(s)));
    // Gap in the live stream → refetch everything that is live.
    const offResync = realtime.onResync(() =>
      dispatch(api.util.invalidateTags(['Problem', 'Incident', 'Summary', 'RootCause', 'Notification'])),
    );
    return () => {
      offStatus();
      offResync();
      realtime.stop();
    };
  }, [dispatch]);

  useEffect(() => {
    if (!tenantId) return;
    realtime.start(tenantId);
    realtime.setTenant(tenantId);
  }, [tenantId]);

  useEffect(() => {
    if (!tenantId) return;
    const onMessage = (msg: RealtimeMessage) => {
      const n = toNotification(msg);
      if (n) dispatch(notificationAdded(n));
      if (msg.type === 'problem.created' && msg.payload.severity >= UI.LIVE_TOAST_MIN_SEVERITY) {
        const p = msg.payload;
        dispatch(
          toastShown(
            p.severity >= 5 ? 'error' : 'warning',
            `New ${severityLabel[p.severity as Severity]} problem on ${p.hostName}: ${p.name}`,
          ),
        );
      }
    };
    const offs = [realtime.subscribe('problems', onMessage)];
    if (canIncidents) offs.push(realtime.subscribe('incidents', onMessage));
    if (canRca) offs.push(realtime.subscribe('rca', onMessage));
    return () => offs.forEach((off) => off());
  }, [tenantId, canIncidents, canRca, dispatch]);

  return null;
}
