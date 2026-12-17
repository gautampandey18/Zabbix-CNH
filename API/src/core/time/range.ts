import type { TimeRange } from '@zabbix-cnh/contracts';
import { DEFAULT_RANGE, MIN_RANGE_MS, RANGE_MS, RANGE_SLACK_MS } from '@/constants';

export interface ResolvedRange {
  from: number;
  to: number;
  range: TimeRange;
}

/** Parses `?from=ISO`, clamps to [1 min, 7 days] and maps to the closest supported range bucket. */
export function parseRange(from: string | null, now: number = Date.now()): ResolvedRange {
  const requested = from ? Date.parse(from) : Number.NaN;
  const span = Number.isFinite(requested)
    ? Math.min(Math.max(now - requested, MIN_RANGE_MS), RANGE_MS['7d'])
    : RANGE_MS[DEFAULT_RANGE];
  const match = (Object.entries(RANGE_MS) as Array<[TimeRange, number]>).find(([, ms]) => span <= ms + RANGE_SLACK_MS);
  return { from: now - span, to: now, range: match?.[0] ?? '7d' };
}
