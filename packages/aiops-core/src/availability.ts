/**
 * Availability from outage intervals (problems that mean "host unavailable").
 * availability = 1 − Σ(outage time per host, merged) / (hosts × window)
 * Also returns a bucketed trend for the overview chart. Pure + unit-tested.
 * (If the client configures Zabbix SLAs, the API can use sla.getsli instead.)
 */
export interface Outage {
  hostId: string;
  start: number;
  end: number;
}

export const AVAILABILITY_PATTERN = /not available|unreachable|ping loss|is down|unavailable/i;

function mergedDowntime(intervals: Outage[], from: number, to: number): number {
  const byHost = new Map<string, Array<[number, number]>>();
  for (const o of intervals) {
    const s = Math.max(o.start, from),
      e = Math.min(o.end, to);
    if (e <= s) continue;
    byHost.set(o.hostId, [...(byHost.get(o.hostId) ?? []), [s, e]]);
  }
  let total = 0;
  for (const list of byHost.values()) {
    list.sort((a, b) => a[0] - b[0]);
    let [cs, ce] = list[0];
    for (const [s, e] of list.slice(1)) {
      if (s <= ce) ce = Math.max(ce, e);
      else {
        total += ce - cs;
        [cs, ce] = [s, e];
      }
    }
    total += ce - cs;
  }
  return total;
}

export function availability(outages: Outage[], hostsTotal: number, from: number, to: number, buckets = 48) {
  const hosts = Math.max(1, hostsTotal);
  const pct = (a: number, b: number) =>
    Math.round((1 - mergedDowntime(outages, a, b) / (hosts * (b - a))) * 10000) / 100;
  const step = (to - from) / buckets;
  const trend: Array<[string, number]> = [];
  for (let i = 0; i < buckets; i++) {
    const a = from + i * step;
    trend.push([new Date(a + step).toISOString(), pct(a, a + step)]);
  }
  return { availabilityPct: pct(from, to), availabilityTrend: trend };
}
