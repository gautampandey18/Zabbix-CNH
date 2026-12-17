import { parseRange } from '@/core/time/range';

describe('parseRange', () => {
  const now = Date.parse('2026-12-10T06:00:00Z');

  it('maps a 1-hour window to the 1h bucket', () => {
    expect(parseRange(new Date(now - 3_600_000).toISOString(), now).range).toBe('1h');
  });

  it('clamps anything longer than 7 days', () => {
    const r = parseRange(new Date(now - 30 * 86_400_000).toISOString(), now);
    expect(r.range).toBe('7d');
    expect(r.to - r.from).toBe(7 * 86_400_000);
  });

  it('falls back to 24h for missing or invalid input', () => {
    expect(parseRange(null, now)).toEqual({ from: now - 86_400_000, to: now, range: '24h' });
    expect(parseRange('not-a-date', now).range).toBe('24h');
  });
});
