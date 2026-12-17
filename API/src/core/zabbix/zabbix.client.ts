import { HttpError, config, createLogger } from '@zabbix-cnh/server-common';
import { HTTP_STATUS, MESSAGES, ZABBIX_CACHE, ZABBIX_JSONRPC } from '@/constants';
import type { ZabbixGroup } from './zabbix.types';

/**
 * Zabbix 7.x JSON-RPC client. Authenticates with an API token in the Authorization header.
 * Tenant isolation is applied by callers, which always pass the tenant's host-group ids.
 */
const log = createLogger('zabbix-client');
let requestId = 0;

export class ZabbixError extends HttpError {
  constructor(message: string) {
    super(HTTP_STATUS.BAD_GATEWAY, `Zabbix API error: ${message}`);
  }
}

export async function zabbixCall<T>(method: string, params: Record<string, unknown> = {}): Promise<T> {
  const started = Date.now();
  let res: Response;
  try {
    res = await fetch(config.zabbix.url, {
      method: 'POST',
      headers: { 'Content-Type': ZABBIX_JSONRPC.CONTENT_TYPE, Authorization: `Bearer ${config.zabbix.token}` },
      body: JSON.stringify({ jsonrpc: ZABBIX_JSONRPC.VERSION, method, params, id: ++requestId }),
      signal: AbortSignal.timeout(config.zabbix.timeoutMs),
      cache: 'no-store',
    });
  } catch (err) {
    log.error('zabbix unreachable', { method, err });
    throw new ZabbixError(MESSAGES.ZABBIX_UNREACHABLE);
  }
  if (!res.ok) throw new ZabbixError(`HTTP ${res.status}`);
  const body = (await res.json()) as { result?: T; error?: { message: string; data?: string } };
  log.debug('zabbix call', { method, ms: Date.now() - started });
  if (body.error) throw new ZabbixError(`${body.error.message} ${body.error.data ?? ''}`.trim());
  return body.result as T;
}

const groupIdCache = new Map<string, { ids: string[]; at: number }>();

/** Host-group names → ids (cached). */
export async function resolveGroupIds(names: string[]): Promise<string[]> {
  const key = [...names].sort().join('|');
  const hit = groupIdCache.get(key);
  if (hit && Date.now() - hit.at < ZABBIX_CACHE.GROUP_IDS_TTL_MS) return hit.ids;
  const groups = await zabbixCall<ZabbixGroup[]>('hostgroup.get', {
    output: ['groupid', 'name'],
    filter: { name: names },
  });
  const ids = groups.map((g) => g.groupid);
  groupIdCache.set(key, { ids, at: Date.now() });
  return ids;
}
