import type { Host, HostStatus } from '@zabbix-cnh/contracts';
import { ZABBIX_AVAILABILITY, ZABBIX_ITEM_KEYS, ZABBIX_MAINTENANCE_ON } from '@/constants';
import type { ZabbixHost, ZabbixItem } from '@/core/zabbix/zabbix.types';

/** "AGRI/ERP" → "ERP" (tenant prefix removed for display). */
export const stripTenantPrefix = (group: string): string =>
  group.includes('/') ? group.split('/').slice(1).join('/') : group;

export function hostStatus(h: Pick<ZabbixHost, 'maintenance_status' | 'interfaces'>): HostStatus {
  if (h.maintenance_status === ZABBIX_MAINTENANCE_ON) return 'maintenance';
  const availability = h.interfaces?.map((i) => i.available) ?? [];
  if (availability.includes(ZABBIX_AVAILABILITY.UNAVAILABLE)) return 'down';
  if (availability.includes(ZABBIX_AVAILABILITY.AVAILABLE)) return 'up';
  return 'unknown';
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Zabbix host + latest items + active problem count → portal Host (id = technical host name). */
export function toHost(h: ZabbixHost, items: ZabbixItem[], tenantGroups: string[], activeProblems: number): Host {
  const own = items.filter((i) => i.hostid === h.hostid);
  const value = (key: string) => Number(own.find((i) => i.key_ === key)?.lastvalue ?? 0);
  const lastClock = Math.max(0, ...own.map((i) => Number(i.lastclock)));
  const group = h.hostgroups.find((g) => tenantGroups.includes(g.name))?.name ?? h.hostgroups[0]?.name ?? '';
  return {
    id: h.host,
    name: h.name,
    ip: h.interfaces?.[0]?.ip ?? '',
    group: stripTenantPrefix(group),
    status: hostStatus(h),
    activeProblems,
    cpuPct: round1(value(ZABBIX_ITEM_KEYS.CPU)),
    memPct: round1(value(ZABBIX_ITEM_KEYS.MEMORY)),
    lastSeen: new Date((lastClock || Date.now() / 1000) * 1000).toISOString(),
  };
}

export function matchesHostFilter(h: Host, search?: string, group?: string): boolean {
  const q = search?.toLowerCase();
  return (!q || `${h.name} ${h.ip} ${h.group}`.toLowerCase().includes(q)) && (!group || h.group === group);
}
