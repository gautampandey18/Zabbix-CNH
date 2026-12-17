import { TOPICS, type PortalAction } from '@zabbix-cnh/contracts';
import { publish, type TenantContext } from '@zabbix-cnh/server-common';
import { logger } from '@/core/http/route-handler';

/** Fire-and-forget audit event on portal.actions – never blocks or fails the user's request. */
export function audit(
  t: TenantContext,
  action: PortalAction['action'],
  target: string,
  details: Record<string, unknown> = {},
): void {
  const event: PortalAction = {
    tenantId: t.tenantId,
    at: new Date().toISOString(),
    actor: { id: t.user.id, name: t.user.name },
    action,
    target,
    details,
  };
  publish(TOPICS.actions, t.tenantId, event).catch((err) =>
    logger.warn('audit publish failed', { action, target, err }),
  );
}
