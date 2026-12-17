import { db, getTenantHostGroups, notFound } from '@zabbix-cnh/server-common';
import type { Host } from '@zabbix-cnh/contracts';
import { MESSAGES, ZABBIX_ITEM_KEYS } from '@/constants';
import { resolveGroupIds, zabbixCall } from '@/core/zabbix/zabbix.client';
import type { ZabbixHost, ZabbixItem } from '@/core/zabbix/zabbix.types';
import { matchesHostFilter, toHost } from './host.mapper';

const HOST_OUTPUT = {
  output: ['hostid', 'host', 'name', 'maintenance_status'],
  selectHostGroups: ['groupid', 'name'],
  selectInterfaces: ['ip', 'available'],
};

async function tenantGroups(tenantId: string) {
  const names = await getTenantHostGroups(tenantId);
  return { names, ids: names.length ? await resolveGroupIds(names) : [] };
}

async function activeCountsByHost(tenantId: string): Promise<Map<string, number>> {
  const { rows } = await db().query<{ host_id: string; n: string }>(
    'SELECT host_id, count(*) AS n FROM problems WHERE tenant_id = $1 AND resolved_at IS NULL GROUP BY host_id',
    [tenantId],
  );
  return new Map(rows.map((r) => [r.host_id, Number(r.n)]));
}

async function loadHosts(
  tenantId: string,
  filter: Record<string, unknown> = {},
): Promise<{ hosts: Host[]; raw: ZabbixHost[] }> {
  const { names, ids } = await tenantGroups(tenantId);
  if (!ids.length) return { hosts: [], raw: [] };
  const raw = await zabbixCall<ZabbixHost[]>('host.get', { groupids: ids, ...HOST_OUTPUT, ...filter });
  if (!raw.length) return { hosts: [], raw };
  const [items, counts] = await Promise.all([
    zabbixCall<ZabbixItem[]>('item.get', {
      hostids: raw.map((h) => h.hostid),
      filter: { key_: [ZABBIX_ITEM_KEYS.CPU, ZABBIX_ITEM_KEYS.MEMORY] },
      output: ['hostid', 'key_', 'lastvalue', 'lastclock'],
    }),
    activeCountsByHost(tenantId),
  ]);
  return { hosts: raw.map((h) => toHost(h, items, names, counts.get(h.host) ?? 0)), raw };
}

export async function listHosts(tenantId: string, opts: { search?: string; group?: string } = {}): Promise<Host[]> {
  const { hosts } = await loadHosts(tenantId);
  return hosts.filter((h) => matchesHostFilter(h, opts.search, opts.group));
}

/** Host by technical name – only if it is in one of the tenant's host groups (404 otherwise). */
export async function getHost(tenantId: string, hostName: string): Promise<{ host: Host; zabbixHost: ZabbixHost }> {
  const { hosts, raw } = await loadHosts(tenantId, { filter: { host: [hostName] } });
  if (!hosts.length) throw notFound(MESSAGES.HOST_NOT_FOUND);
  return { host: hosts[0], zabbixHost: raw[0] };
}
