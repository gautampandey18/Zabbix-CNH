/*
 * Metric anomaly detection: an exponentially weighted baseline (mean + variance) per host item.
 *
 *   z = (x − mean) / std
 *   |z| ≥ openZ after warm-up → anomaly opens; the baseline is frozen while it is open
 *   |z| < closeZ              → anomaly closes (back to normal)
 *   still open after maxOpenSamples → the new level is accepted as normal (re-baselined) and the anomaly closes
 *
 * Pure and stateless: the caller keeps one Baseline per series.
 */

export const ANOMALY = {
  /** EWMA weight of the newest sample (≈ last 10 samples dominate). */
  alpha: 0.1,
  /** Samples before a series can raise anything. */
  warmup: 12,
  openZ: 4,
  closeZ: 2,
  maxOpenSamples: 30,
  /** |z| at or above this raises the problem as Average (opens an incident), below it as Warning. */
  averageZ: 8,
  /** Std floor as a fraction of |mean|, so flat series don't divide by ~0. */
  minRelStd: 0.02,
} as const;

export interface Baseline {
  n: number;
  mean: number;
  variance: number;
  /** Samples since the current anomaly opened; 0 = no open anomaly. */
  open: number;
}

export interface Observation {
  baseline: Baseline;
  event: 'open' | 'close' | null;
  z: number;
  /** Std of the baseline the sample was compared with. */
  std: number;
}

export function observe(b: Baseline | undefined, x: number, cfg = ANOMALY): Observation {
  if (!b) return { baseline: { n: 1, mean: x, variance: 0, open: 0 }, event: null, z: 0, std: 0 };
  const std = Math.max(Math.sqrt(b.variance), Math.abs(b.mean) * cfg.minRelStd, 1e-9);
  const z = (x - b.mean) / std;

  if (b.open) {
    if (Math.abs(z) < cfg.closeZ) return { baseline: { ...b, open: 0 }, event: 'close', z, std };
    if (b.open >= cfg.maxOpenSamples) return { baseline: { ...b, mean: x, open: 0 }, event: 'close', z, std };
    return { baseline: { ...b, open: b.open + 1 }, event: null, z, std };
  }
  if (b.n >= cfg.warmup && Math.abs(z) >= cfg.openZ) return { baseline: { ...b, open: 1 }, event: 'open', z, std };

  const d = x - b.mean;
  return {
    baseline: {
      n: b.n + 1,
      mean: b.mean + cfg.alpha * d,
      variance: (1 - cfg.alpha) * (b.variance + cfg.alpha * d * d),
      open: 0,
    },
    event: null,
    z,
    std,
  };
}
