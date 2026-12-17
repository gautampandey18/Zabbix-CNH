import { sanitizeSearch, type SearchResults } from '@zabbix-cnh/contracts';
import { searchActiveProblems, searchIncidents, type TenantContext } from '@zabbix-cnh/server-common';
import { SEARCH } from '@/constants';
import { listHosts } from '@/modules/monitoring/hosts.service';

/**
 * Header search across the active tenant: hosts (Zabbix), active problems and incidents (database).
 * Incidents are only returned when the user's role in this tenant can read them.
 */
export async function searchTenant(t: TenantContext, rawQuery: unknown): Promise<SearchResults> {
  const query = sanitizeSearch(rawQuery);
  if (query.length < SEARCH.MIN_LENGTH) return { query, hosts: [], problems: [], incidents: [] };
  const [hosts, problems, incidents] = await Promise.all([
    listHosts(t.tenantId, { search: query }).then((h) => h.slice(0, SEARCH.PER_TYPE)),
    searchActiveProblems(t.tenantId, query, SEARCH.PER_TYPE),
    t.can('incidents:read') ? searchIncidents(t.tenantId, query, SEARCH.PER_TYPE) : Promise.resolve([]),
  ]);
  return { query, hosts, problems, incidents };
}
