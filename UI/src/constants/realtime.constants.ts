/** WebSocket client settings (protocol: docs/06-api/API_DOCUMENTATION.md). */
export const REALTIME = {
  BASE_DELAY_MS: 1_000,
  MAX_DELAY_MS: 30_000,
  HEARTBEAT_MS: 25_000,
  /** ±30 % jitter on reconnect delays. */
  JITTER: 0.3,
  SOCKET_OPEN: 1,
} as const;

export const WS_CLOSE_CODES = {
  NORMAL: 1000,
  UNAUTHORIZED: 4401,
  FORBIDDEN_TENANT: 4403,
} as const;
