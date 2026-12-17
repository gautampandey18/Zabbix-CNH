import http from 'node:http';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import { WebSocketServer, type WebSocket } from 'ws';
import { TOPICS, WS_CLOSE, type ClientFrame, type RealtimeMessage, type ServerFrame } from '@zabbix-cnh/contracts';
import {
  consume,
  createLogger,
  getRolesInTenant,
  verifyAccessToken,
  HttpError,
  type ConsumerHandle,
  type LocalGatewayInfo,
} from '@zabbix-cnh/server-common';
import { CLOSE_REASON, GATEWAY } from './constants/gateway.constants.js';
import { Hub, canSubscribe, type HubSession } from './hub.js';

/*
 * WebSocket gateway
 *   aiops.problems / aiops.incidents / aiops.rca / aiops.summary ──▶ Hub ──▶ browsers
 * Each instance uses its own consumer group so EVERY instance sees EVERY message (fan-out).
 * Scale horizontally behind a load balancer with WebSocket support (sticky sessions not required:
 * a reconnect to another instance gets a "resync" and the portal refetches over REST).
 */
const log = createLogger('ws-gateway');
const INSTANCE = process.env.HOSTNAME ?? os.hostname();

const hub = new Hub(GATEWAY.REPLAY_BUFFER_SIZE);
let messagesOut = 0;

interface Conn extends HubSession {
  ws: WebSocket;
  userId?: string;
  /** Frames received while an auth round-trip is in flight are replayed afterwards. */
  pending: string[] | null;
  authTimer?: NodeJS.Timeout;
  expiryTimer?: NodeJS.Timeout;
}

function send(ws: WebSocket, frame: ServerFrame) {
  if (ws.readyState !== ws.OPEN) return;
  if (ws.bufferedAmount > GATEWAY.MAX_BUFFERED_BYTES) {
    ws.close(CLOSE_REASON.TOO_SLOW, 'client too slow'); // portal reconnects and resyncs
    return;
  }
  ws.send(JSON.stringify(frame));
  if ('seq' in frame && 'payload' in frame) messagesOut++;
}

async function handleAuth(c: Conn, f: Extract<ClientFrame, { type: 'auth' }>) {
  c.pending = [];
  try {
    const user = await verifyAccessToken(f.token);
    if (!f.tenantId) throw new HttpError(400, 'tenantId required');
    const roles = await getRolesInTenant(user.id, f.tenantId);
    if (!roles.length) {
      c.ws.close(WS_CLOSE.forbiddenTenant, 'forbidden tenant');
      return;
    }
    clearTimeout(c.authTimer);
    clearTimeout(c.expiryTimer);
    c.userId = user.id;
    c.tenantId = f.tenantId;
    c.roles = roles;
    // Drop subscriptions the role no longer allows (e.g. after a tenant switch).
    [...c.topics].forEach((t) => !canSubscribe(roles, t) && c.topics.delete(t));
    const ms = user.exp * 1000 - Date.now();
    c.expiryTimer = setTimeout(() => c.ws.close(WS_CLOSE.unauthorized, 'token expired'), Math.max(0, ms));
    send(c.ws, { type: 'ready', tenantId: f.tenantId, seq: hub.currentSeq(f.tenantId), epoch: hub.epoch });
    const queued = c.pending;
    c.pending = null;
    queued.forEach((raw) => onFrame(c, raw));
  } catch (err) {
    c.pending = null;
    log.warn('auth rejected', { reason: (err as Error).message });
    c.ws.close(WS_CLOSE.unauthorized, 'unauthorized');
  }
}

function onFrame(c: Conn, raw: string) {
  if (c.pending) {
    if (c.pending.length < GATEWAY.MAX_PENDING_FRAMES) c.pending.push(raw);
    return;
  }
  let f: ClientFrame;
  try {
    f = JSON.parse(raw);
  } catch {
    return;
  }
  if (f.type === 'auth') return void handleAuth(c, f);
  if (f.type === 'ping') return send(c.ws, { type: 'pong' });
  if (!c.userId) return c.ws.close(WS_CLOSE.unauthorized, 'unauthorized');
  if (f.type === 'subscribe') {
    if (!canSubscribe(c.roles, f.topic))
      return send(c.ws, { type: 'error', code: 403, message: `Not allowed to subscribe to ${f.topic}` });
    c.topics.add(f.topic);
  } else if (f.type === 'unsubscribe') {
    c.topics.delete(f.topic);
  } else if (f.type === 'resume') {
    hub.resume(c, f.since, f.epoch);
  }
}

/* ---------------- HTTP + WS ---------------- */

export interface GatewayHandle {
  info: LocalGatewayInfo;
  /** Close every socket with 1012 "restarting" – clients reconnect and resume (developer tools). */
  dropAll(): void;
  close(): Promise<void>;
}

export async function startGateway(): Promise<GatewayHandle> {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://gateway');
    if (url.pathname === GATEWAY.HEALTH_PATH) {
      // ?tenantId= adds that tenant's current sequence (shown on the portal's Integrations page).
      const tenantId = url.searchParams.get('tenantId');
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({
          ok: true,
          instance: INSTANCE,
          connections: hub.size,
          epoch: hub.epoch,
          messagesOut,
          seq: tenantId ? hub.currentSeq(tenantId) : undefined,
        }),
      );
      return;
    }
    res.writeHead(404).end();
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: GATEWAY.MAX_PAYLOAD_BYTES });

  server.on('upgrade', (req, socket, head) => {
    if (!req.url?.startsWith(GATEWAY.PATH)) return socket.destroy();
    if (GATEWAY.ALLOWED_ORIGINS.length && !GATEWAY.ALLOWED_ORIGINS.includes(req.headers.origin ?? '')) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws));
  });

  wss.on('connection', (ws: WebSocket) => {
    const c: Conn = {
      id: randomUUID(),
      ws,
      tenantId: null,
      roles: [],
      topics: new Set(),
      pending: null,
      send: (f) => send(ws, f),
    };
    hub.add(c);
    c.authTimer = setTimeout(
      () => !c.userId && ws.close(WS_CLOSE.unauthorized, 'auth timeout'),
      GATEWAY.AUTH_TIMEOUT_MS,
    );
    ws.on('message', (data) => onFrame(c, data.toString()));
    ws.on('close', () => {
      clearTimeout(c.authTimer);
      clearTimeout(c.expiryTimer);
      hub.remove(c);
    });
  });

  // Protocol-level heartbeat: drop half-open sockets.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      const anyWs = ws as WebSocket & { isAliveFlag?: boolean };
      if (anyWs.isAliveFlag === false) {
        ws.terminate();
        continue;
      }
      anyWs.isAliveFlag = false;
      ws.ping();
      ws.once('pong', () => {
        anyWs.isAliveFlag = true;
      });
    }
  }, GATEWAY.HEARTBEAT_MS);

  // Each instance uses its own consumer group so EVERY instance sees EVERY message (fan-out).
  const groupId = `${GATEWAY.CONSUMER_GROUP_PREFIX}${INSTANCE}`;
  const consumer: ConsumerHandle = await consume({
    topics: [TOPICS.problems, TOPICS.incidents, TOPICS.rca, TOPICS.summary],
    groupId,
    clientSuffix: 'gateway',
    sessionTimeout: GATEWAY.KAFKA_SESSION_TIMEOUT_MS,
    onMessage: async ({ value, offset }) => {
      try {
        const m = JSON.parse(value) as RealtimeMessage;
        if (m?.tenantId && m.type) hub.publish(m);
      } catch {
        log.warn('bad message', { offset });
      }
    },
  });
  log.info('consuming aiops topics', { groupId });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(GATEWAY.PORT, () => resolve());
  });
  log.info(`WebSocket gateway on :${GATEWAY.PORT}${GATEWAY.PATH}`, { epoch: hub.epoch });

  return {
    info: {
      connections: () => hub.size,
      seq: (tenantId: string) => hub.currentSeq(tenantId),
      epoch: hub.epoch,
      messagesOut: () => messagesOut,
    },
    dropAll() {
      wss.clients.forEach((ws) => ws.close(CLOSE_REASON.RESTARTING, 'restarting'));
    },
    async close() {
      clearInterval(heartbeat);
      wss.clients.forEach((ws) => ws.close(CLOSE_REASON.RESTARTING, 'restarting'));
      await consumer.stop();
      await new Promise<void>((r) => server.close(() => r()));
    },
  };
}
