import { readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { TOPICS, type ZabbixStreamEvent } from '@zabbix-cnh/contracts';
import { config, createLogger, publishRaw } from '@zabbix-cnh/server-common';
import { SIMULATOR } from './constants/simulator.constants.js';
import { handleItsm, ITSM_PATH } from './itsm.js';
import { handleRpc } from './jsonrpc.js';
import { World, type HostGroupDef, type ProblemTemplate } from './world.js';

/*
 * Zabbix simulator for local development:
 *  - publishes connector-format events to zabbix.events.raw
 *    (Kafka in services mode, the in-process bus in local mode – same as the real Zabbix → Kafka connector)
 *  - serves the Zabbix JSON-RPC subset on :8081/api_jsonrpc.php
 */
const log = createLogger('zabbix-simulator');

export interface SimulatorHandle {
  world: World;
  /** Raise one problem now (developer tools / tests). */
  raiseProblem(opts?: { host?: string; severity?: number; name?: string; groups?: string[] }): Promise<void>;
  close(): Promise<void>;
}

export async function startSimulator(): Promise<SimulatorHandle> {
  const loadJson = <T>(file: string): T =>
    JSON.parse(readFileSync(path.join(SIMULATOR.MOCK_DATA_DIR, file), 'utf8')) as T;
  const world = new World(
    loadJson<HostGroupDef[]>('zabbix/host-groups.json'),
    loadJson<ProblemTemplate[]>('zabbix/problem-templates.json'),
  );
  const timers = new Set<NodeJS.Timeout>();

  async function emit(e: ZabbixStreamEvent) {
    // The real connector keys by nothing in particular; we key by host for partition spread.
    await publishRaw(TOPICS.zabbixEvents, e.hosts[0]?.host ?? '', JSON.stringify(e));
    log.info(e.value ? 'problem' : 'recovery', {
      eventid: e.eventid,
      host: e.hosts[0]?.host,
      name: e.name,
      severity: e.severity,
    });
  }

  async function stream() {
    // Seed a few problems so the portal isn't empty.
    for (let i = 0; i < SIMULATOR.SEED_PROBLEMS; i++) await emit(world.raise().event);
    const iv = setInterval(async () => {
      try {
        world.tick();
        if (Math.random() < SIMULATOR.ANOMALY_PROBABILITY) {
          const h = world.injectAnomaly();
          log.info('anomaly injected', { host: h.host, metric: h.spike?.metric });
        }
        for (const v of world.itemValues()) await publishRaw(TOPICS.zabbixMetrics, v.host.host, JSON.stringify(v));
        if (Math.random() < SIMULATOR.RAISE_PROBABILITY) {
          const { event, cascades } = world.raise();
          await emit(event);
          cascades.forEach((c, i) => {
            const t = setTimeout(
              () => {
                timers.delete(t);
                emit(world.raise(c.host, { name: c.name, severity: c.severity }).event).catch((err) =>
                  log.error('emit failed', { err }),
                );
              },
              (i + 1) * SIMULATOR.CASCADE_DELAY_MS,
            );
            timers.add(t);
          });
        } else {
          const r = world.resolveRandom();
          if (r) await emit(r);
        }
      } catch (err) {
        log.error('stream tick failed', { err });
      }
    }, SIMULATOR.EVENT_INTERVAL_MS);
    timers.add(iv);
  }

  const server = http.createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/healthz') {
      res.writeHead(200).end('ok');
      return;
    }
    if (req.url?.startsWith(ITSM_PATH)) {
      await handleItsm(req, res);
      return;
    }
    if (req.method !== 'POST' || !req.url?.startsWith(SIMULATOR.RPC_PATH)) {
      res.writeHead(404).end();
      return;
    }
    let raw = '';
    for await (const chunk of req) raw += chunk;
    let body: { id?: number; method?: string; params?: Record<string, unknown> };
    try {
      body = JSON.parse(raw);
    } catch {
      res
        .writeHead(200, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32700, message: 'Parse error' }, id: null }));
      return;
    }
    const auth = req.headers.authorization;
    const needsAuth = body.method !== 'apiinfo.version';
    if (needsAuth && auth !== `Bearer ${config.zabbix.token}`) {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({
          jsonrpc: '2.0',
          error: { code: -32602, message: 'Invalid params.', data: 'Not authorized.' },
          id: body.id,
        }),
      );
      return;
    }
    try {
      const result = handleRpc(world, body.method ?? '', body.params ?? {});
      res
        .writeHead(200, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ jsonrpc: '2.0', result, id: body.id }));
    } catch (e) {
      const err = e as Error & { code?: number };
      res
        .writeHead(200, { 'Content-Type': 'application/json' })
        .end(
          JSON.stringify({ jsonrpc: '2.0', error: { code: err.code ?? -32500, message: err.message }, id: body.id }),
        );
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(SIMULATOR.PORT, () => resolve());
  });
  log.info(`Zabbix JSON-RPC simulator on :${SIMULATOR.PORT}${SIMULATOR.RPC_PATH}`);
  stream().catch((err) => log.error('event stream unavailable (Kafka down?) – continuing with JSON-RPC only', { err }));

  return {
    world,
    async raiseProblem(opts = {}) {
      // A named host, else a random host from the given host groups (the caller's tenant), else any host.
      const inGroups = opts.groups?.length ? world.hosts.filter((h) => opts.groups!.includes(h.group)) : [];
      const host = opts.host
        ? world.hosts.find((h) => h.host === opts.host || h.name === opts.host)
        : inGroups[Math.floor(Math.random() * inGroups.length)];
      const tpl =
        opts.name || opts.severity
          ? { name: opts.name ?? 'Manual test problem', severity: opts.severity ?? 4 }
          : undefined;
      const { event } = world.raise(host, tpl);
      await emit(event);
    },
    async close() {
      timers.forEach((t) => clearTimeout(t));
      await new Promise<void>((r) => server.close(() => r()));
    },
  };
}
