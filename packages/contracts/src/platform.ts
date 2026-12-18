import type { Host, Incident, IncidentStatus, Problem } from './domain.js';

/* DTOs for the header tools (search, notifications) and the Integrations page. */

/** GET /api/search?q= – type-ahead across the active tenant. Incidents only when the role can read them. */
export interface SearchResults {
  query: string;
  hosts: Host[];
  problems: Problem[];
  incidents: Incident[];
}

export type NotificationKind = 'problem' | 'incident' | 'rca';

/** GET /api/notifications – recent events for the bell, newest first. */
export interface NotificationItem {
  /** Stable id: kind + entity id (+ timestamp for RCA runs). */
  id: string;
  kind: NotificationKind;
  severity: number;
  title: string;
  subtitle: string;
  at: string;
  /** Where clicking the notification goes. */
  target: { type: 'host' | 'incident' | 'rca'; id: string };
}

/** GET /api/aiops/incidents/counts – KPI strip on the Incidents page. */
export type IncidentCounts = Record<IncidentStatus, number> & { active: number };

export interface TopicStatus {
  name: string;
  partitions: number | null;
  consumerGroups: string[];
  messagesPerSec: number | null;
  /** Messages produced but not yet processed by the slowest consumer group. */
  lag: number | null;
  totalMessages: number | null;
}

/** GET /api/platform/integrations – health of every link in Zabbix → Kafka → AIOps → WebSocket → portal. */
export interface IntegrationsStatus {
  runtime: 'local' | 'services';
  checkedAt: string;
  zabbix: {
    ok: boolean;
    endpoint: string;
    version: string | null;
    latencyMs: number | null;
    hostGroups: number;
    error?: string;
  };
  kafka: {
    ok: boolean;
    transport: 'in-process' | 'kafka';
    brokers: string[];
    topics: TopicStatus[];
    error?: string;
  };
  realtime: {
    ok: boolean;
    endpoint: string;
    connections: number | null;
    epoch: string | null;
    lastSequence: number | null;
    messagesSent: number | null;
    error?: string;
  };
  /** ITSM connector: tickets of this tenant's incidents (aiops.incidents → ITSM tool). */
  itsm: {
    ok: boolean;
    endpoint: string;
    latencyMs: number | null;
    /** Incidents at or above this Zabbix severity get a ticket. */
    minSeverity: number;
    tickets: number | null;
    openTickets: number | null;
    /** Newest first, at most 5. */
    recent: ItsmTicketSummary[];
    error?: string;
  };
}

export interface ItsmTicketSummary {
  number: string;
  /** Incident id. */
  correlationId: string;
  priority: string;
  state: string;
  updatedAt: string;
}

export type IntegrationTarget = 'zabbix' | 'kafka' | 'realtime' | 'itsm';

/** POST /api/platform/integrations/test */
export interface ConnectionTestResult {
  target: IntegrationTarget;
  ok: boolean;
  latencyMs: number;
  message: string;
}

/** POST /api/dev/simulate – local runtime only. */
export type DevAction = 'raise-problem' | 'drop-realtime';
