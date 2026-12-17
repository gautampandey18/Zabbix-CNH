import type { Incident, MonitoringSummary, Problem, RootCauseAnalysis } from './domain.js';

/** Kafka topics. Every message on aiops.* / portal.* is keyed by tenantId (per-tenant ordering). */
export const TOPICS = {
  /** Raw events from the Zabbix Kafka connector (Zabbix event JSON, see zabbix.ts). */
  zabbixEvents: 'zabbix.events.raw',
  /** Raw item values from the Zabbix Kafka connector (tag-filtered). */
  zabbixMetrics: 'zabbix.metrics.raw',
  /** Enriched, tenant-scoped problems. */
  problems: 'aiops.problems',
  /** Incidents created/updated by the correlation engine or by users. */
  incidents: 'aiops.incidents',
  /** Root-cause analyses. */
  rca: 'aiops.rca',
  /** Summary deltas for the overview page. */
  summary: 'aiops.summary',
  /** Audit trail of user actions (ack, status change, feedback). */
  actions: 'portal.actions',
} as const;
export type TopicName = (typeof TOPICS)[keyof typeof TOPICS];

/** What travels on aiops.* topics and, unchanged, to the browser. */
export type RealtimeMessage =
  | { type: 'problem.created' | 'problem.updated'; tenantId: string; payload: Problem }
  | { type: 'problem.resolved'; tenantId: string; payload: { id: string; resolvedAt: string } }
  | { type: 'incident.created' | 'incident.updated'; tenantId: string; payload: Incident }
  | { type: 'rca.updated'; tenantId: string; payload: RootCauseAnalysis }
  | { type: 'summary.updated'; tenantId: string; payload: Partial<MonitoringSummary> };

export type RealtimeTopic = 'problems' | 'incidents' | 'rca' | 'summary';

export function realtimeTopicOf(type: RealtimeMessage['type']): RealtimeTopic {
  if (type.startsWith('problem')) return 'problems';
  if (type.startsWith('incident')) return 'incidents';
  if (type.startsWith('rca')) return 'rca';
  return 'summary';
}

/** Frame sent to the browser: the message plus a per-tenant sequence number for resume. */
export type ServerFrame =
  | (RealtimeMessage & { seq: number })
  /** epoch identifies the gateway instance's sequence space; a different epoch means "refetch". */
  | { type: 'ready'; tenantId: string; seq: number; epoch: string }
  | { type: 'resync'; tenantId: string; seq: number; epoch: string }
  | { type: 'error'; code: number; message: string }
  | { type: 'pong' };

export type ClientFrame =
  | { type: 'auth'; token: string | null; tenantId: string | null }
  | { type: 'subscribe' | 'unsubscribe'; topic: RealtimeTopic }
  | { type: 'resume'; since: number; epoch: string }
  | { type: 'ping' };

export interface PortalAction {
  tenantId: string;
  at: string;
  actor: { id: string; name: string };
  action: 'problem.ack' | 'incident.status' | 'incident.assign' | 'incident.comment' | 'rca.feedback' | 'dev.simulate';
  target: string;
  details: Record<string, unknown>;
}

/** WebSocket close codes shared by gateway and portal. */
export const WS_CLOSE = { unauthorized: 4401, forbiddenTenant: 4403 } as const;
