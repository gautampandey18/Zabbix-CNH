import type { TimeRange } from '@zabbix-cnh/contracts';

/** Supported time ranges for summary and metrics, in milliseconds. */
export const RANGE_MS: Record<TimeRange, number> = {
  '1h': 3_600_000,
  '6h': 21_600_000,
  '24h': 86_400_000,
  '7d': 604_800_000,
};

export const DEFAULT_RANGE: TimeRange = '24h';
export const MIN_RANGE_MS = 60_000;
/** Clock slack when matching a requested range to a bucket. */
export const RANGE_SLACK_MS = 60_000;
/** Ranges longer than this use trend.get instead of history.get. */
export const TRENDS_FROM_RANGE: TimeRange = '7d';
/** Number of points in the availability trend chart. */
export const AVAILABILITY_BUCKETS = 48;

export const INCIDENT_STATUS_FILTERS = ['active', 'open', 'investigating', 'mitigated', 'resolved'] as const;
export const DEFAULT_INCIDENT_STATUS = 'active';

export const SEVERITY_MIN = 0;
export const SEVERITY_MAX = 5;

/** Global search: results per type, minimum query length. */
export const SEARCH = { PER_TYPE: 5, MIN_LENGTH: 2 } as const;

/** Notifications bell: how far back and how many, lowest problem severity worth a notification (Average). */
export const NOTIFICATIONS = { WINDOW_HOURS: 24, LIMIT: 30, MIN_PROBLEM_SEVERITY: 3 } as const;
