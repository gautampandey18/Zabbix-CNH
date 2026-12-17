/** WebSocket gateway settings. Environment variables override the defaults. */
export const GATEWAY = {
  PORT: Number(process.env.WS_PORT ?? 6300),
  PATH: '/ws',
  HEALTH_PATH: '/healthz',
  ALLOWED_ORIGINS: (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  AUTH_TIMEOUT_MS: 10_000,
  HEARTBEAT_MS: 30_000,
  MAX_PAYLOAD_BYTES: 64 * 1024,
  MAX_BUFFERED_BYTES: 1_000_000,
  MAX_PENDING_FRAMES: 50,
  REPLAY_BUFFER_SIZE: 2_000,
  CONSUMER_GROUP_PREFIX: 'ws-gateway-',
  KAFKA_SESSION_TIMEOUT_MS: 30_000,
} as const;

export const CLOSE_REASON = {
  TOO_SLOW: 1013,
  RESTARTING: 1012,
} as const;
