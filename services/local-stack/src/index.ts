/*
 * Zabbix-CNH local stack – the whole back end in ONE Node process, no Docker, no Kafka, no PostgreSQL server.
 *
 *   embedded PostgreSQL (PGlite, data in .local-data/)    ← same schema + seed as production
 *   in-process event bus                                  ← same topics and messages as Kafka
 *   Zabbix simulator  :8081  (JSON-RPC + event stream)
 *   AIOps engine            (enrich → correlate → RCA)
 *   WebSocket gateway :6300
 *   Next.js API       :6200
 *
 * Usage:  npm run dev            (from the repo root – also starts the UI on :3000)
 *         npm run dev:reset      (wipe local data and start fresh)
 */
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, '../../..');
const DATA_DIR = path.join(REPO, '.local-data', 'pglite');

// ---- environment first: server-common reads it when imported ----
try {
  process.loadEnvFile(path.join(REPO, '.env'));
} catch {
  /* no .env – defaults below */
}
process.env.RUNTIME_MODE = 'local';
process.env.AUTH_MODE ??= 'mock';
process.env.ZABBIX_API_URL ??= `http://localhost:${process.env.SIM_PORT ?? 8081}/api_jsonrpc.php`;
process.env.ZABBIX_API_TOKEN ??= 'dev-zabbix-token';
process.env.ITSM_API_URL ??= `http://localhost:${process.env.SIM_PORT ?? 8081}/itsm/api`;
process.env.WS_GATEWAY_HEALTH_URL ??= `http://localhost:${process.env.WS_PORT ?? 6300}/healthz`;
const API_PORT = Number(process.env.API_PORT ?? 6200);
const RESET = process.argv.includes('--reset');

async function main() {
  const { createLogger, registerLocalRuntime } = await import('@zabbix-cnh/server-common');
  const log = createLogger('local-stack');
  const { PGlite } = await import('@electric-sql/pglite');
  const { InProcessBus } = await import('./bus.js');
  const { toPgResult } = await import('./pg-result.js');

  // ---- embedded PostgreSQL ----
  if (RESET && existsSync(DATA_DIR)) {
    rmSync(DATA_DIR, { recursive: true, force: true });
    log.info('local data wiped');
  }
  mkdirSync(DATA_DIR, { recursive: true });
  const pg = new PGlite(DATA_DIR);
  await pg.waitReady;
  const tenantsTable = (await pg.query<{ t: string | null }>("SELECT to_regclass('public.tenants')::text AS t")).rows[0]
    ?.t;
  const fresh = tenantsTable === null || tenantsTable === undefined;
  if (fresh) {
    await pg.exec(readFileSync(path.join(REPO, 'database/schema/001_schema.sql'), 'utf8'));
    await pg.exec(readFileSync(path.join(REPO, 'mock-data/database/seed_dev.sql'), 'utf8'));
    log.info('embedded database created from database/schema + mock-data seed', { dir: path.relative(REPO, DATA_DIR) });
  } else {
    log.info('embedded database opened', { dir: path.relative(REPO, DATA_DIR) });
  }

  const bus = new InProcessBus((topic, err) => log.error('bus handler failed', { topic, err }));
  const runtime = {
    db: {
      query: async (text: string, params?: unknown[]) => {
        return toPgResult(await pg.query<Record<string, unknown>>(text, params as unknown[] | undefined));
      },
      close: () => pg.close(),
    },
    bus,
    startedAt: Date.now(),
  } as Parameters<typeof registerLocalRuntime>[0];
  registerLocalRuntime(runtime);

  // ---- services (same code as their standalone entry points) ----
  const { startSimulator } = await import('../../zabbix-simulator/src/simulator.js');
  const { startEngine } = await import('../../aiops-engine/src/engine.js');
  const { startGateway } = await import('../../ws-gateway/src/gateway.js');
  const engine = await startEngine();
  const gateway = await startGateway();
  runtime.gateway = gateway.info;
  const simulator = await startSimulator();
  runtime.dev = {
    raiseProblem: (opts) => simulator.raiseProblem(opts),
    dropRealtime: () => gateway.dropAll(),
  };

  // ---- Next.js API in this process (route handlers share the database and bus above) ----
  const { default: next } = await import('next');
  const app = next({
    dev: process.env.NODE_ENV !== 'production',
    dir: path.join(REPO, 'API'),
    hostname: 'localhost',
    port: API_PORT,
  });
  await app.prepare();
  const handle = app.getRequestHandler();
  const server = http.createServer((req, res) => {
    // Log slow API calls – a local stall is easier to spot in the console than in the browser.
    const started = Date.now();
    res.on('close', () => {
      const ms = Date.now() - started;
      if (ms > 2000)
        log.warn('slow API request', { method: req.method, url: req.url, ms, finished: res.writableFinished });
    });
    void handle(req, res);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(API_PORT, resolve);
  });
  log.info(`API on http://localhost:${API_PORT}/api – local stack ready (no Docker)`);
  if (process.env.NODE_ENV !== 'production') void warmRoutes(API_PORT, log);

  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    log.info('shutting down');
    await Promise.allSettled([simulator.close(), engine.stop(), gateway.close(), new Promise((r) => server.close(r))]);
    await app.close?.().catch(() => undefined);
    await pg.close().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

/**
 * Next.js dev compiles each route on its first request (seconds each). Touch every API route once in the
 * background so the portal's first screens load instantly.
 */
async function warmRoutes(port: number, log: { info: (m: string, f?: Record<string, unknown>) => void }) {
  const paths = [
    '/api/me',
    '/api/monitoring/summary',
    '/api/monitoring/hosts',
    '/api/monitoring/problems',
    '/api/aiops/incidents',
    '/api/aiops/incidents/counts',
    '/api/search?q=warm',
    '/api/notifications',
    '/api/platform/integrations',
    '/api/aiops/incidents/INC-0/correlation',
    '/api/aiops/incidents/INC-0/root-cause',
    '/api/aiops/incidents/INC-0',
    '/api/monitoring/hosts/warm',
    '/api/monitoring/hosts/warm/metrics',
  ];
  const headers = { Authorization: 'Bearer mock-token', 'X-Tenant-Id': 'cnh-agri' };
  const started = Date.now();
  for (const p of paths) {
    await fetch(`http://localhost:${port}${p}`, { headers }).catch(() => undefined);
  }
  for (const [p, method] of [
    ['/api/monitoring/problems/0/ack', 'POST'],
    ['/api/aiops/incidents/INC-0/comments', 'POST'],
    ['/api/platform/integrations/test', 'POST'],
    ['/api/dev/simulate', 'POST'],
    ['/api/aiops/incidents/INC-0/root-cause/feedback', 'POST'],
    ['/api/aiops/incidents/INC-0', 'PATCH'],
  ] as const) {
    await fetch(`http://localhost:${port}${p}`, {
      method,
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: '{}',
    }).catch(() => undefined);
  }
  log.info('API routes compiled', { ms: Date.now() - started });
}

main().catch((err) => {
  console.error('[local-stack] failed to start:', err);
  if ((err as NodeJS.ErrnoException)?.code === 'EADDRINUSE') {
    console.error(
      'A port is already in use (6200 API, 6300 WebSocket, 8081 Zabbix simulator). Stop the other process or change API_PORT / WS_PORT / SIM_PORT in .env.',
    );
  }
  process.exit(1);
});
