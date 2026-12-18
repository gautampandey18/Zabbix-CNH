import { ANOMALY, observe, serviceOf, tenantForGroups, type Baseline } from '@zabbix-cnh/aiops-core';
import { ANOMALY_PROBLEM_PREFIX, Severity, type Problem, type ZabbixStreamItemValue } from '@zabbix-cnh/contracts';
import { ENGINE } from './constants/engine.constants.js';
import { ingestProblem, loadGroupMap, resolveProblem, type PipelineResult } from './pipeline.js';

/*
 * zabbix.metrics.raw ──▶ baseline per host item ──▶ anomaly opens  → AIOps problem (same pipeline as Zabbix problems:
 *                                                                     store → correlate → incident → RCA → portal)
 *                                                └─ anomaly closes → problem resolved
 */

// ponytail: baselines live in memory – lost on restart (re-learned after ANOMALY.warmup samples) and per engine
// replica (Kafka keys by host, so a host stays on one replica). Persist them (Valkey / TimescaleDB) when that matters.
const baselines = new Map<string, Baseline>();
/** series → id of its open anomaly problem. */
const openProblems = new Map<string, string>();

const round = (n: number) => (Math.abs(n) >= 100 ? n.toFixed(0) : n.toFixed(1));

export async function processMetric(v: ZabbixStreamItemValue): Promise<PipelineResult | null> {
  const x = Number(v.value);
  if ((v.type !== 0 && v.type !== 3) || !Number.isFinite(x)) return null; // text items have no baseline
  const tenantId = tenantForGroups(v.groups, await loadGroupMap());
  if (!tenantId) return null;

  const series = `${v.host.host}|${v.itemid}`;
  const before = baselines.get(series);
  const { baseline, event, z, std } = observe(before, x);
  baselines.set(series, baseline);

  if (event === 'open' && before) {
    const id = `${ANOMALY_PROBLEM_PREFIX}${v.itemid}-${v.clock}`;
    openProblems.set(series, id);
    const service = serviceOf({ groups: v.groups, tags: v.item_tags ?? [] });
    const p: Problem = {
      id,
      eventId: id,
      hostId: v.host.host,
      hostName: v.host.name,
      name: `Anomaly: ${v.name} ${z > 0 ? 'above' : 'below'} baseline (${round(x)} vs ${round(before.mean)} ± ${round(std)})`,
      severity: Math.abs(z) >= ANOMALY.averageZ ? Severity.Average : Severity.Warning,
      startedAt: new Date(v.clock * 1000).toISOString(),
      acknowledged: false,
      tags: { source: 'aiops-anomaly', item: v.name, z: z.toFixed(1), service },
      service,
    };
    return ingestProblem(p, tenantId);
  }
  if (event === 'close') {
    const id = openProblems.get(series);
    openProblems.delete(series);
    if (id) return resolveProblem(id, new Date(v.clock * 1000).toISOString(), tenantId, ENGINE.ANOMALY_AUTHOR);
  }
  return null;
}
