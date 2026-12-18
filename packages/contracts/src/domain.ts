/* Domain model shared by the portal, API, AIOps engine and WebSocket gateway. */

/** Zabbix trigger severities (0..5). */
export const Severity = {
  NotClassified: 0,
  Information: 1,
  Warning: 2,
  Average: 3,
  High: 4,
  Disaster: 5,
} as const;
export type Severity = (typeof Severity)[keyof typeof Severity];

export type Role = 'viewer' | 'operator' | 'engineer' | 'tenant_admin' | 'platform_admin';

export interface Tenant {
  id: string;
  name: string;
  roles: Role[];
}

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  tenants: Tenant[];
  defaultTenantId?: string;
}

/* ---------- Monitoring ---------- */

export type HostStatus = 'up' | 'down' | 'unknown' | 'maintenance';

export interface Host {
  id: string;
  name: string;
  ip: string;
  group: string;
  status: HostStatus;
  activeProblems: number;
  cpuPct: number;
  memPct: number;
  lastSeen: string;
}

export interface Problem {
  id: string;
  eventId: string;
  hostId: string;
  hostName: string;
  name: string;
  severity: Severity;
  startedAt: string;
  acknowledged: boolean;
  resolvedAt?: string;
  tags: Record<string, string>;
  service?: string;
  incidentId?: string;
}

/** Problems raised by AIOps anomaly detection (not by a Zabbix trigger) have ids with this prefix. */
export const ANOMALY_PROBLEM_PREFIX = 'AN-';
/** False for AIOps-raised problems: they have no Zabbix event to acknowledge. */
export const isZabbixProblem = (problemId: string) => !problemId.startsWith(ANOMALY_PROBLEM_PREFIX);

export interface MonitoringSummary {
  hostsTotal: number;
  hostsDown: number;
  activeProblems: number;
  availabilityPct: number;
  problemsBySeverity: Record<number, number>;
  availabilityTrend: Array<[string, number]>;
}

export interface MetricSeries {
  itemKey: string;
  label: string;
  unit: string;
  points: Array<[string, number]>;
}

export type TimeRange = '1h' | '6h' | '24h' | '7d';

/* ---------- AIOps ---------- */

export type IncidentStatus = 'open' | 'investigating' | 'mitigated' | 'resolved';

export interface Incident {
  id: string;
  tenantId: string;
  title: string;
  severity: Severity;
  status: IncidentStatus;
  createdAt: string;
  updatedAt: string;
  assignee?: string;
  affectedServices: string[];
  correlatedProblemCount: number;
  activeProblemCount: number;
  correlationScore: number;
  /** Optimistic-concurrency version; PATCH must send it back. */
  version: number;
  resolvedAt?: string;
}

export interface TimelineEvent {
  at: string;
  kind: 'problem' | 'status' | 'comment' | 'rca';
  text: string;
  author?: string;
}

export interface IncidentDetail extends Incident {
  summary: string;
  problems: Problem[];
  timeline: TimelineEvent[];
  rootCauseId?: string;
  resolutionNote?: string;
}

export interface CorrelationNode {
  id: string;
  label: string;
  kind: 'host' | 'service' | 'problem';
  severity?: Severity;
}

export interface CorrelationEdge {
  source: string;
  target: string;
  weight: number;
  reason: 'topology' | 'temporal' | 'textual' | 'tag';
}

export interface CorrelationGraph {
  incidentId: string;
  nodes: CorrelationNode[];
  edges: CorrelationEdge[];
}

export interface RootCauseCandidate {
  id: string;
  entity: string;
  entityKind: 'host' | 'service' | 'network' | 'change';
  hypothesis: string;
  confidence: number;
  evidence: string[];
  suggestedActions: string[];
}

export interface RootCauseAnalysis {
  incidentId: string;
  generatedAt: string;
  modelVersion: string;
  candidates: RootCauseCandidate[];
}
