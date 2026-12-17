/** REST endpoints of the Zabbix-CNH API (relative to VITE_API_BASE_URL, default /api). */
export const API_ENDPOINTS = {
  ME: '/me',
  SUMMARY: '/monitoring/summary',
  HOSTS: '/monitoring/hosts',
  host: (id: string) => `/monitoring/hosts/${encodeURIComponent(id)}`,
  hostMetrics: (id: string) => `/monitoring/hosts/${encodeURIComponent(id)}/metrics`,
  PROBLEMS: '/monitoring/problems',
  ackProblem: (id: string) => `/monitoring/problems/${encodeURIComponent(id)}/ack`,
  INCIDENTS: '/aiops/incidents',
  incident: (id: string) => `/aiops/incidents/${encodeURIComponent(id)}`,
  incidentComments: (id: string) => `/aiops/incidents/${encodeURIComponent(id)}/comments`,
  correlation: (id: string) => `/aiops/incidents/${encodeURIComponent(id)}/correlation`,
  rootCause: (id: string) => `/aiops/incidents/${encodeURIComponent(id)}/root-cause`,
  rcaFeedback: (id: string) => `/aiops/incidents/${encodeURIComponent(id)}/root-cause/feedback`,
  INCIDENT_COUNTS: '/aiops/incidents/counts',
  SEARCH: '/search',
  NOTIFICATIONS: '/notifications',
  INTEGRATIONS: '/platform/integrations',
  INTEGRATIONS_TEST: '/platform/integrations/test',
  DEV_SIMULATE: '/dev/simulate',
} as const;

export const API_HEADERS = {
  AUTHORIZATION: 'Authorization',
  TENANT: 'X-Tenant-Id',
  CORRELATION_ID: 'X-Correlation-Id',
  ACCEPT: 'Accept',
} as const;

/** RTK Query cache tags. */
export const API_TAGS = [
  'Summary',
  'Host',
  'Problem',
  'Incident',
  'Correlation',
  'RootCause',
  'Notification',
  'Integration',
] as const;
export type ApiTag = (typeof API_TAGS)[number];
export const LIST_ID = 'LIST';

export const HTTP_STATUS = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  SERVICE_UNAVAILABLE: 503,
} as const;
