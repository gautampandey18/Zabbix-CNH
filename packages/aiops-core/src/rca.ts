import type { Problem, RootCauseAnalysis, RootCauseCandidate } from '@zabbix-cnh/contracts';

/**
 * Baseline root-cause scoring. Each host involved in the incident is a candidate:
 *   score = Σ severityWeight × earliness  (+ bonus if it raised the first alert)
 * earliness = exp(-(t - t0) / 5 min). Confidence = score share among candidates.
 * Swap in a learned model later; keep this output shape.
 */
export const RCA_MODEL_VERSION = 'heuristic-rca-0.1';

const SEV_WEIGHT = [0.1, 0.2, 0.4, 0.7, 1.0, 1.4];

const PLAYBOOK: Array<[RegExp, string[], RootCauseCandidate['entityKind']?]> = [
  [
    /deadlock|transaction|mssql|sql|database|db/i,
    [
      'Check blocking sessions and long-running queries',
      'Review scheduled DB maintenance jobs (index rebuild, backups)',
      'Kill the head blocker after DBA review',
    ],
  ],
  [/cpu/i, ['Identify the top CPU processes on the host', 'Check for recent deployments or job schedule changes']],
  [/memory/i, ['Check for memory leaks or oversized caches', 'Restart the leaking service during a safe window']],
  [/disk|space/i, ['Free space or extend the volume', 'Rotate or archive logs']],
  [
    /agent is not available|unreachable|ping|icmp|interface|link|packet/i,
    [
      'Check network path, switch port and firewall changes',
      'Verify the host is powered on and the agent service is running',
    ],
    'network',
  ],
  [
    /http|response time|latency|api/i,
    ['Check upstream dependencies (DB, cache) for the slow endpoint', 'Scale out the web tier if saturated'],
  ],
  [/queue|ingest|backlog|lag/i, ['Scale consumers', 'Check for a stuck or failing consumer']],
];

function actionsFor(names: string[]): { actions: string[]; kind?: RootCauseCandidate['entityKind'] } {
  for (const [re, actions, kind] of PLAYBOOK) if (names.some((n) => re.test(n))) return { actions, kind };
  return { actions: ['Review recent changes on this host', 'Check the host’s Zabbix latest data'] };
}

const fmtMin = (ms: number) => `${Math.round(ms / 60_000)} min`;

export function analyzeRootCause(incidentId: string, problems: Problem[], now = new Date()): RootCauseAnalysis {
  const base: RootCauseAnalysis = {
    incidentId,
    generatedAt: now.toISOString(),
    modelVersion: RCA_MODEL_VERSION,
    candidates: [],
  };
  if (!problems.length) return base;

  const t0 = Math.min(...problems.map((p) => Date.parse(p.startedAt)));
  const byHost = new Map<string, Problem[]>();
  problems.forEach((p) => byHost.set(p.hostId, [...(byHost.get(p.hostId) ?? []), p]));

  const scored = [...byHost.entries()].map(([host, ps]) => {
    const first = Math.min(...ps.map((p) => Date.parse(p.startedAt)));
    let score = ps.reduce(
      (s, p) => s + SEV_WEIGHT[p.severity] * Math.exp(-(Date.parse(p.startedAt) - t0) / 300_000),
      0,
    );
    if (first === t0) score += 0.5;
    return { host, ps, first, score };
  });

  const total = scored.reduce((s, c) => s + c.score, 0) || 1;
  const otherHostsAfter = (first: number) => scored.filter((c) => c.first > first).length;

  base.candidates = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((c, i) => {
      const names = c.ps.map((p) => p.name);
      const worst = c.ps.reduce((a, b) => (b.severity > a.severity ? b : a));
      const { actions, kind } = actionsFor(names);
      const downstream = otherHostsAfter(c.first);
      const evidence = [
        c.first === t0
          ? 'Raised the first alert of this incident'
          : `First alert ${fmtMin(c.first - t0)} after the incident started`,
        `${c.ps.length} problem${c.ps.length > 1 ? 's' : ''} on this host; most severe: ${worst.name}`,
      ];
      if (downstream > 0) evidence.push(`${downstream} other host${downstream > 1 ? 's' : ''} alerted afterwards`);
      return {
        id: `c${i + 1}`,
        entity: c.host + (c.ps[0].service ? ` (${c.ps[0].service})` : ''),
        entityKind: kind ?? 'host',
        hypothesis: `${worst.name} on ${c.host} ${c.first === t0 && downstream ? 'started the cascade' : 'contributed to the incident'}`,
        confidence: Math.round((c.score / total) * 100) / 100,
        evidence,
        suggestedActions: actions,
      };
    });
  return base;
}
