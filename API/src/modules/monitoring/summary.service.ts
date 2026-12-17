import { AVAILABILITY_PATTERN, availability } from '@zabbix-cnh/aiops-core';
import { activeProblemCounts, db } from '@zabbix-cnh/server-common';
import type { MonitoringSummary } from '@zabbix-cnh/contracts';
import { AVAILABILITY_BUCKETS } from '@/constants';
import { parseRange } from '@/core/time/range';
import { listHosts } from './hosts.service';

interface OutageRow {
  host_id: string;
  name: string;
  started_at: Date;
  resolved_at: Date | null;
}

/** KPIs for the overview: host counts from Zabbix, problem counts + availability from the AIOps store. */
export async function getSummary(tenantId: string, fromIso: string | null): Promise<MonitoringSummary> {
  const { from, to } = parseRange(fromIso);
  const [hosts, counts, outageRows] = await Promise.all([
    listHosts(tenantId),
    activeProblemCounts(tenantId),
    db().query<OutageRow>(
      `SELECT host_id, name, started_at, resolved_at FROM problems
        WHERE tenant_id = $1 AND started_at < $3 AND (resolved_at IS NULL OR resolved_at > $2)`,
      [tenantId, new Date(from), new Date(to)],
    ),
  ]);
  const outages = outageRows.rows
    .filter((r) => AVAILABILITY_PATTERN.test(r.name))
    .map((r) => ({ hostId: r.host_id, start: r.started_at.getTime(), end: (r.resolved_at ?? new Date(to)).getTime() }));

  return {
    hostsTotal: hosts.length,
    hostsDown: hosts.filter((h) => h.status === 'down').length,
    activeProblems: counts.total,
    problemsBySeverity: counts.bySeverity,
    ...availability(outages, hosts.length, from, to, AVAILABILITY_BUCKETS),
  };
}
