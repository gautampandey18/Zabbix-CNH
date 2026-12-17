import type { CorrelationEdge, CorrelationGraph, CorrelationNode, Problem } from '@zabbix-cnh/contracts';
import { textual } from './correlate.js';

/** Builds the correlation graph shown on the Correlation screen from an incident's problems. */
export function buildCorrelationGraph(incidentId: string, problems: Problem[]): CorrelationGraph {
  const nodes = new Map<string, CorrelationNode>();
  const edges: CorrelationEdge[] = [];

  for (const p of problems) {
    const svcId = `svc:${p.service ?? 'Unknown'}`;
    if (!nodes.has(svcId)) nodes.set(svcId, { id: svcId, label: p.service ?? 'Unknown', kind: 'service' });
    const hostId = `host:${p.hostId}`;
    if (!nodes.has(hostId)) {
      nodes.set(hostId, { id: hostId, label: p.hostName, kind: 'host' });
      edges.push({ source: hostId, target: svcId, weight: 0.9, reason: 'topology' });
    }
    const pid = `p:${p.id}`;
    nodes.set(pid, { id: pid, label: p.name.slice(0, 40), kind: 'problem', severity: p.severity });
    edges.push({ source: pid, target: hostId, weight: 1, reason: 'topology' });
  }

  // Temporal / textual links between problems on different hosts.
  const sorted = [...problems].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i],
        b = sorted[j];
      if (a.hostId === b.hostId) continue;
      const dt = Date.parse(b.startedAt) - Date.parse(a.startedAt);
      if (dt > 5 * 60_000) break;
      const tx = textual(a.name, b.name);
      edges.push({
        source: `p:${a.id}`,
        target: `p:${b.id}`,
        weight: Math.round(Math.max(1 - dt / 300_000, tx) * 100) / 100,
        reason: tx >= 0.3 ? 'textual' : 'temporal',
      });
    }
  }
  return { incidentId, nodes: [...nodes.values()], edges };
}
