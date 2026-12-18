/**
 * Typed environment config. Fails fast on missing values in production – but not while `next build`
 * collects route metadata (NEXT_PHASE=phase-production-build): secrets are injected at runtime, not build time.
 */
const isBuildPhase = process.env.NEXT_PHASE === 'phase-production-build';

function str(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') {
    if (process.env.NODE_ENV === 'production' && !isBuildPhase) throw new Error(`Missing required env var ${name}`);
    return '';
  }
  return v;
}

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  authMode: (process.env.AUTH_MODE === 'oidc' ? 'oidc' : 'mock') as 'oidc' | 'mock',
  oidc: {
    issuer: str('OIDC_ISSUER', ''),
    audience: str('OIDC_AUDIENCE', ''),
    jwksUri: str('OIDC_JWKS_URI', ''),
  },
  databaseUrl: str('DATABASE_URL', 'postgres://aiops:aiops@localhost:5432/aiops'),
  kafka: {
    brokers: str('KAFKA_BROKERS', 'localhost:9092')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    clientId: str('KAFKA_CLIENT_ID', 'zabbix-cnh'),
    ssl: process.env.KAFKA_SSL === 'true',
    sasl: process.env.KAFKA_SASL_MECHANISM
      ? {
          mechanism: process.env.KAFKA_SASL_MECHANISM as 'plain' | 'scram-sha-256' | 'scram-sha-512',
          username: process.env.KAFKA_SASL_USERNAME ?? '',
          password: process.env.KAFKA_SASL_PASSWORD ?? '',
        }
      : undefined,
  },
  zabbix: {
    url: str('ZABBIX_API_URL', 'http://localhost:8081/api_jsonrpc.php'),
    token: str('ZABBIX_API_TOKEN', 'dev-zabbix-token'),
    timeoutMs: Number(process.env.ZABBIX_TIMEOUT_MS ?? 10_000),
  },
  /** Generic ITSM REST endpoint (local: the mock ITSM inside the Zabbix simulator). */
  itsm: {
    url: str('ITSM_API_URL', 'http://localhost:8081/itsm/api'),
    token: str('ITSM_API_TOKEN', 'dev-itsm-token'),
    timeoutMs: Number(process.env.ITSM_TIMEOUT_MS ?? 10_000),
    /** Incidents at or above this Zabbix severity get a ticket (4 = High). */
    minSeverity: Number(process.env.ITSM_MIN_SEVERITY ?? 4),
  },
};

if (
  config.env === 'production' &&
  config.authMode === 'mock' &&
  !isBuildPhase &&
  process.env.RUNTIME_MODE !== 'local'
) {
  throw new Error('AUTH_MODE=mock is not allowed in production');
}
