import { analyzeRootCause } from '@zabbix-cnh/aiops-core';
import { TOPICS, isZabbixStreamEvent, realtimeTopicOf, type RealtimeMessage } from '@zabbix-cnh/contracts';
import {
  activeProblemCounts,
  addTimeline,
  consume,
  createLogger,
  db,
  getIncident,
  getIncidentProblems,
  getRca,
  publishRealtime,
  saveRca,
  type ConsumerHandle,
} from '@zabbix-cnh/server-common';
import { ENGINE } from './constants/engine.constants.js';
import { processEvent } from './pipeline.js';

/*
 * AIOps engine
 *   zabbix.events.raw ──▶ enrich → store → correlate ──▶ aiops.problems / aiops.incidents
 *                                          └─ (debounced) RCA ──▶ aiops.rca
 */
const log = createLogger('aiops-engine');
const rcaTimers = new Map<string, NodeJS.Timeout>();

const topicFor = (m: RealtimeMessage) =>
  ({ problems: TOPICS.problems, incidents: TOPICS.incidents, rca: TOPICS.rca, summary: TOPICS.summary })[
    realtimeTopicOf(m.type)
  ];

async function runRca(incidentId: string) {
  rcaTimers.delete(incidentId);
  const { rows } = await db().query<{ tenant_id: string }>('SELECT tenant_id FROM incidents WHERE id = $1', [
    incidentId,
  ]);
  const tenantId = rows[0]?.tenant_id;
  if (!tenantId) return;
  const problems = await getIncidentProblems(incidentId);
  const previous = await getRca(incidentId);
  const analysis = analyzeRootCause(incidentId, problems);
  await saveRca(analysis);
  const topChanged = previous?.candidates[0]?.entity !== analysis.candidates[0]?.entity;
  if (topChanged && analysis.candidates.length) {
    await addTimeline(
      incidentId,
      'rca',
      `Root-cause analysis: top hypothesis ${analysis.candidates[0].entity} (${Math.round(analysis.candidates[0].confidence * 100)}%)`,
      ENGINE.RCA_AUTHOR,
    );
    const inc = await getIncident(incidentId, tenantId);
    if (inc) await publishRealtime(TOPICS.incidents, { type: 'incident.updated', tenantId, payload: inc });
  }
  await publishRealtime(TOPICS.rca, { type: 'rca.updated', tenantId, payload: analysis });
  log.info('rca published', { incidentId, top: analysis.candidates[0]?.entity });
}

function scheduleRca(incidentId: string) {
  clearTimeout(rcaTimers.get(incidentId));
  rcaTimers.set(
    incidentId,
    setTimeout(
      () => runRca(incidentId).catch((err) => log.error('rca failed', { incidentId, err })),
      ENGINE.RCA_DEBOUNCE_MS,
    ),
  );
}

export interface EngineHandle {
  stop(): Promise<void>;
}

export async function startEngine(): Promise<EngineHandle> {
  const consumer: ConsumerHandle = await consume({
    topics: [TOPICS.zabbixEvents],
    groupId: ENGINE.CONSUMER_GROUP,
    clientSuffix: ENGINE.CLIENT_SUFFIX,
    sessionTimeout: ENGINE.KAFKA_SESSION_TIMEOUT_MS,
    // One message at a time per partition keeps per-host ordering (problem before its recovery).
    onMessage: async ({ value, offset }) => {
      let event: unknown;
      try {
        event = JSON.parse(value);
      } catch {
        log.warn('skipping non-JSON message', { offset });
        return;
      }
      if (!isZabbixStreamEvent(event)) {
        log.warn('skipping unknown event shape', { offset });
        return;
      }
      try {
        const result = await processEvent(event);
        if (!result) return;
        for (const m of result.messages) await publishRealtime(topicFor(m), m);
        result.rcaIncidents.forEach(scheduleRca);
        if (result.tenantId && result.messages.length) {
          const counts = await activeProblemCounts(result.tenantId);
          await publishRealtime(TOPICS.summary, {
            type: 'summary.updated',
            tenantId: result.tenantId,
            payload: { activeProblems: counts.total, problemsBySeverity: counts.bySeverity },
          });
        }
      } catch (err) {
        log.error('event processing failed', { offset, err });
      }
    },
  });
  log.info('consuming', { topic: TOPICS.zabbixEvents });
  return {
    async stop() {
      rcaTimers.forEach((t) => clearTimeout(t));
      await consumer.stop();
    },
  };
}
