import {
  HttpError,
  getTenantHostGroups,
  isLocalRuntime,
  localRuntime,
  type TenantContext,
} from '@zabbix-cnh/server-common';
import type { DevAction } from '@zabbix-cnh/contracts';
import { HTTP_STATUS, PLATFORM_MESSAGES } from '@/constants';
import { audit } from '@/core/audit/audit.service';

export const isDevAction = (v: unknown): v is DevAction => v === 'raise-problem' || v === 'drop-realtime';

/**
 * Developer tools (local runtime only): raise a Zabbix problem on demand, or drop every WebSocket
 * connection to watch the portal reconnect and resume. Returns 404 in Azure / services mode.
 */
export async function runDevAction(
  t: TenantContext,
  body: { action?: unknown; severity?: unknown },
): Promise<{ ok: true; message: string }> {
  if (!isLocalRuntime() || !localRuntime().dev) throw new HttpError(HTTP_STATUS.NOT_FOUND, PLATFORM_MESSAGES.DEV_ONLY);
  if (!isDevAction(body.action)) throw new HttpError(HTTP_STATUS.BAD_REQUEST, PLATFORM_MESSAGES.UNKNOWN_ACTION);
  const dev = localRuntime().dev!;
  audit(t, 'dev.simulate', String(body.action));
  if (body.action === 'drop-realtime') {
    dev.dropRealtime();
    return { ok: true, message: 'All WebSocket connections closed – clients reconnect and resume.' };
  }
  const severity =
    Number.isInteger(body.severity) && (body.severity as number) >= 0 && (body.severity as number) <= 5
      ? (body.severity as number)
      : 4;
  // Raised on a host of the caller's tenant, so it arrives on their live stream.
  await dev.raiseProblem({
    severity,
    name: 'Developer test: synthetic problem',
    groups: await getTenantHostGroups(t.tenantId),
  });
  return { ok: true, message: 'Synthetic Zabbix problem raised – watch it arrive over the live stream.' };
}
