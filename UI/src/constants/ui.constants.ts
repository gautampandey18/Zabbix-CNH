import type { TimeRange } from '@/types/domain';

/** Look-and-feel and behaviour constants for the UI. */
export const UI = {
  DRAWER_WIDTH: 240,
  TOAST_AUTO_HIDE_MS: 5_000,
  /** API calls give up after this long (reads are retried once). */
  REQUEST_TIMEOUT_MS: 8_000,
  /** Toasts waiting to be shown; older ones are dropped. */
  TOAST_QUEUE_MAX: 3,
  TABLE_PAGE_SIZE: 25,
  TABLE_PAGE_SIZE_OPTIONS: [10, 25, 50, 100],
  PREVIEW_TABLE_SIZE: 10,
  SUMMARY_POLLING_MS: 60_000,
  DEFAULT_TIME_RANGE: '24h' as TimeRange,
  TIME_RANGES: ['1h', '6h', '24h', '7d'] as TimeRange[],
  SEARCH_MAX_LENGTH: 100,
  CHART_HEIGHT: 320,
  SLA_TARGET_PCT: 99.5,
  /** Counter turns amber at this share of a text limit. */
  COUNTER_WARN_RATIO: 0.93,
  /** Header search. */
  SEARCH_MIN_LENGTH: 2,
  SEARCH_DEBOUNCE_MS: 200,
  /** Notifications bell keeps at most this many items. */
  NOTIFICATIONS_MAX: 50,
  /** New live problems at or above this severity (High) also pop a toast. */
  LIVE_TOAST_MIN_SEVERITY: 4,
  /** Integrations page refresh. */
  INTEGRATIONS_POLL_MS: 3_000,
  /** Kafka consumer lag colours. */
  LAG_WARNING: 100,
  LAG_CRITICAL: 500,
  /** Header height on desktop / phone (two rows). */
  HEADER_HEIGHT: 64,
} as const;

/** Default filters (can be overridden through the URL). */
export const DEFAULT_FILTERS = {
  PROBLEMS_MIN_SEVERITY: 2, // Warning
  INCIDENT_STATUS: 'active',
} as const;

export const THRESHOLDS = {
  HOST_USAGE_CRITICAL: 90,
  HOST_USAGE_WARNING: 75,
  CONFIDENCE_GOOD: 75,
  CONFIDENCE_FAIR: 50,
} as const;
