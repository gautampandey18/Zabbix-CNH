import type { Problem } from '@zabbix-cnh/contracts';

/**
 * Baseline alert correlation (explainable, deterministic). Replace or augment with an
 * ML model later – keep the same inputs/outputs so the engine and UI don't change.
 *
 * score(problem, incident) = max over the incident's problems q of
 *     topology(p,q) * temporal(p,q) + 0.2 * textual(p,q) + 0.1 * tagOverlap(p,q)
 * topology: same host 1.0, same service 0.7, else 0.15 (same tenant, unrelated)
 * temporal: exp(-Δt / 10 min)
 */
export interface OpenIncident {
  id: string;
  lastActivityAt: string;
  problems: Array<Pick<Problem, 'hostId' | 'service' | 'name' | 'startedAt' | 'tags'>>;
}

export type CorrelationDecision =
  | { action: 'attach'; incidentId: string; score: number; reasons: string[] }
  | { action: 'create'; score: number; reasons: string[] }
  | { action: 'standalone'; reasons: string[] };

export const CORRELATION = {
  attachThreshold: 0.45,
  windowMs: 30 * 60_000,
  temporalTauMs: 10 * 60_000,
  minSeverityForIncident: 3, // Average+
} as const;

const tokens = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2),
  );

export function textual(a: string, b: string): number {
  const A = tokens(a),
    B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((t) => B.has(t) && inter++);
  return inter / (A.size + B.size - inter);
}

function tagOverlap(a: Record<string, string>, b: Record<string, string>): number {
  const keys = Object.keys(a).filter((k) => k !== 'service');
  if (!keys.length) return 0;
  return keys.filter((k) => b[k] === a[k]).length / keys.length;
}

export function pairScore(
  p: OpenIncident['problems'][number],
  q: OpenIncident['problems'][number],
): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let topo = 0.15;
  if (p.hostId === q.hostId) {
    topo = 1;
    reasons.push('topology:host');
  } else if (p.service && p.service === q.service) {
    topo = 0.7;
    reasons.push('topology:service');
  }
  const dt = Math.abs(Date.parse(p.startedAt) - Date.parse(q.startedAt));
  const temporal = Math.exp(-dt / CORRELATION.temporalTauMs);
  if (dt <= 5 * 60_000) reasons.push('temporal');
  const tx = textual(p.name, q.name);
  if (tx >= 0.3) reasons.push('textual');
  const tg = tagOverlap(p.tags ?? {}, q.tags ?? {});
  if (tg > 0) reasons.push('tag');
  return { score: Math.min(1, topo * temporal + 0.2 * tx + 0.1 * tg), reasons };
}

export function correlate(p: Problem, open: OpenIncident[], now = Date.now()): CorrelationDecision {
  let best: { id: string; score: number; reasons: string[] } | null = null;
  for (const inc of open) {
    if (now - Date.parse(inc.lastActivityAt) > CORRELATION.windowMs) continue;
    for (const q of inc.problems) {
      const s = pairScore(p, q);
      if (!best || s.score > best.score) best = { id: inc.id, score: s.score, reasons: s.reasons };
    }
  }
  if (best && best.score >= CORRELATION.attachThreshold) {
    return { action: 'attach', incidentId: best.id, score: best.score, reasons: best.reasons };
  }
  if (p.severity >= CORRELATION.minSeverityForIncident) return { action: 'create', score: 1, reasons: ['new'] };
  return { action: 'standalone', reasons: ['below incident severity'] };
}

/** Running mean of attach scores → the "grouping confidence" shown in the portal. */
export function nextCorrelationScore(current: number, count: number, added: number): number {
  return Math.round(((current * count + added) / (count + 1)) * 100) / 100;
}

export function incidentTitle(p: Pick<Problem, 'name' | 'hostName'>): string {
  return `${p.name} on ${p.hostName}`;
}

export function incidentSummary(problems: Array<Pick<Problem, 'hostId' | 'service' | 'name' | 'startedAt'>>): string {
  if (!problems.length) return '';
  const sorted = [...problems].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
  const hosts = new Set(sorted.map((p) => p.hostId));
  const services = [...new Set(sorted.map((p) => p.service).filter(Boolean))];
  return (
    `${problems.length} Zabbix problem${problems.length > 1 ? 's' : ''} across ${hosts.size} host${hosts.size > 1 ? 's' : ''}` +
    (services.length ? ` (${services.join(', ')})` : '') +
    ` were grouped by topology and timing. First signal: ${sorted[0].name} on ${sorted[0].hostId}.`
  );
}
