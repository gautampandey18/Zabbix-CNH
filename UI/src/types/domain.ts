/* Domain model shared by the portal. Mirrors the Next.js backend DTOs. */

/** Zabbix trigger severities (0..5). */
export enum Severity {
  NotClassified = 0,
  Information = 1,
  Warning = 2,
  Average = 3,
  High = 4,
  Disaster = 5,
}

export type Role = 'viewer' | 'operator' | 'engineer' | 'tenant_admin' | 'platform_admin';

export interface Tenant {
  id: string;
  name: string;
  /** Roles the current user holds inside this tenant. */
  roles: Role[];
}

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  tenants: Tenant[];
  defaultTenantId?: string;
}

/* ---------- R1: Monitoring ---------- */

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
  lastSeen: string; // ISO
}

export interface Problem {
  id: string;
  eventId: string;
  hostId: string;
  hostName: string;
  name: string;
  severity: Severity;
  startedAt: string; // ISO
  acknowledged: boolean;
  resolvedAt?: string;
  tags: Record<string, string>;
  service?: string;
  incidentId?: string;
}

export interface MonitoringSummary {
  hostsTotal: number;
  hostsDown: number;
  activeProblems: number;
  availabilityPct: number;
  problemsBySeverity: Record<Severity, number>;
  /** Availability trend, [isoTimestamp, pct] */
  availabilityTrend: Array<[string, number]>;
}

export interface MetricSeries {
  itemKey: string;
  label: string;
  unit: string;
  points: Array<[string, number]>;
}

export type TimeRange = '1h' | '6h' | '24h' | '7d';

/* ---------- R2: AIOps ---------- */

export type IncidentStatus = 'open' | 'investigating' | 'mitigated' | 'resolved';

export interface Incident {
  id: string;
  title: string;
  severity: Severity;
  status: IncidentStatus;
  createdAt: string;
  updatedAt: string;
  assignee?: string;
  affectedServices: string[];
  correlatedProblemCount: number;
  activeProblemCount: number;
  /** 0..1 – model confidence that alerts were grouped correctly */
  correlationScore: number;
  /** Optimistic-concurrency version – send back on PATCH (409 if stale). */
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
  /** Users this tenant can assign to (only returned to roles with incidents:assign). */
  assignees?: string[];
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
  /** 0..1 strength of the learned relationship */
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
  confidence: number; // 0..1
  evidence: string[];
  suggestedActions: string[];
}

export interface RootCauseAnalysis {
  incidentId: string;
  generatedAt: string;
  modelVersion: string;
  candidates: RootCauseCandidate[];
}

/* ---------- Realtime ---------- */

export type RealtimeTopic = 'problems' | 'incidents' | 'rca' | 'summary';

export type RealtimeMessage =
  | { type: 'problem.created' | 'problem.updated'; tenantId: string; payload: Problem }
  | { type: 'problem.resolved'; tenantId: string; payload: { id: string; resolvedAt: string } }
  | { type: 'incident.created' | 'incident.updated'; tenantId: string; payload: Incident }
  | { type: 'rca.updated'; tenantId: string; payload: RootCauseAnalysis }
  | { type: 'summary.updated'; tenantId: string; payload: Partial<MonitoringSummary> };
