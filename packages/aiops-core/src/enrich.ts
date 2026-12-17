import type { Problem, Severity, ZabbixStreamEvent } from '@zabbix-cnh/contracts';

/** groupName → tenantId (from tenant_host_groups). */
export type GroupTenantMap = Map<string, string>;

export function tenantForGroups(groups: string[], map: GroupTenantMap): string | null {
  for (const g of groups) {
    const t = map.get(g);
    if (t) return t;
  }
  return null;
}

export function tagsToRecord(tags: ZabbixStreamEvent['tags'] = []): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { tag, value } of tags) out[tag] = value;
  return out;
}

/** Service = "service" tag, else the part of the host group after the tenant prefix ("AGRI/ERP" → "ERP"). */
export function serviceOf(e: Pick<ZabbixStreamEvent, 'tags' | 'groups'>): string {
  const tag = e.tags?.find((t) => t.tag.toLowerCase() === 'service')?.value;
  if (tag) return tag;
  const g = e.groups?.[0] ?? '';
  return g.includes('/') ? g.split('/').slice(1).join('/') : g || 'Unknown';
}

/** Problem event (value=1) → portal Problem. Host id = Zabbix technical host name. */
export function toProblem(e: ZabbixStreamEvent): Problem {
  const host = e.hosts[0] ?? { host: 'unknown', name: 'unknown' };
  return {
    id: String(e.eventid),
    eventId: String(e.eventid),
    hostId: host.host,
    hostName: host.name,
    name: e.name,
    severity: Math.max(0, Math.min(5, e.severity)) as Severity,
    startedAt: new Date(e.clock * 1000).toISOString(),
    acknowledged: false,
    tags: tagsToRecord(e.tags),
    service: serviceOf(e),
  };
}
