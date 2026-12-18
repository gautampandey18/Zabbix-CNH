import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Zabbix simulator settings (local development only). */
export const SIMULATOR = {
  PORT: Number(process.env.SIM_PORT ?? 8081),
  RPC_PATH: '/api_jsonrpc.php',
  EVENT_INTERVAL_MS: Number(process.env.SIM_EVENT_INTERVAL_MS ?? 8_000),
  CASCADE_DELAY_MS: 20_000,
  SEED_PROBLEMS: 6,
  RAISE_PROBABILITY: 0.65,
  /** Chance per tick of a metric spike that only anomaly detection catches (≈ one every ~2 min). */
  ANOMALY_PROBABILITY: Number(process.env.SIM_ANOMALY_PROBABILITY ?? 0.07),
  ZABBIX_VERSION: '7.0.6',
  /** Mock data lives in the repo-level mock-data/ directory (overridable for containers). */
  MOCK_DATA_DIR: process.env.MOCK_DATA_DIR ?? path.resolve(here, '../../../../mock-data'),
} as const;
