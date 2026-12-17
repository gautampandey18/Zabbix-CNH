import { Severity, type TimeRange } from '@/types/domain';

export const severityLabel: Record<Severity, string> = {
  [Severity.NotClassified]: 'Not classified',
  [Severity.Information]: 'Information',
  [Severity.Warning]: 'Warning',
  [Severity.Average]: 'Average',
  [Severity.High]: 'High',
  [Severity.Disaster]: 'Disaster',
};

export const ALL_SEVERITIES: Severity[] = [
  Severity.Disaster,
  Severity.High,
  Severity.Average,
  Severity.Warning,
  Severity.Information,
  Severity.NotClassified,
];

export function formatPct(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}

/** "3m", "2h 5m", "4d 1h" – used for problem/incident age. */
export function formatDuration(fromIso: string, now: Date = new Date()): string {
  const ms = Math.max(0, now.getTime() - new Date(fromIso).getTime());
  const m = Math.floor(ms / 60_000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  const d = Math.floor(h / 24);
  return `${d}d ${h % 24}h`;
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function timeRangeToFrom(range: TimeRange, now: Date = new Date()): string {
  const hours = { '1h': 1, '6h': 6, '24h': 24, '7d': 168 }[range];
  return new Date(now.getTime() - hours * 3_600_000).toISOString();
}
