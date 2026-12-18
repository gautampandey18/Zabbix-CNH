/** API-wide application constants. */
export const APP = {
  NAME: 'zabbix-cnh-api',
  DEFAULT_PORT: 6200,
} as const;

/** Display name written to timelines when the actor is the system rather than a user. */
export const SYSTEM_ACTOR = 'Zabbix-CNH';

export const PORTAL_SIGNATURE = 'via Zabbix-CNH portal';

/** Integrations page: where the WebSocket gateway health endpoint and public URL live. */
export const PLATFORM = {
  WS_HEALTH_URL: process.env.WS_GATEWAY_HEALTH_URL ?? 'http://localhost:6300/healthz',
  WS_PUBLIC_URL: process.env.PUBLIC_WS_URL ?? '/ws',
  CHECK_TIMEOUT_MS: 5_000,
  /** Consumer groups that read each topic (the gateway's group has the instance name appended). */
  ENGINE_GROUP: 'aiops-engine',
  ANOMALY_GROUP: 'aiops-anomaly',
  ITSM_GROUP: 'itsm-connector',
  /** Tickets listed on the ITSM card. */
  RECENT_TICKETS: 5,
  GATEWAY_GROUP_PREFIX: 'ws-gateway-',
} as const;
