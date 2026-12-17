/*
 * Runtime mode.
 *
 *   RUNTIME_MODE=local    – no Docker, no external Kafka/PostgreSQL. `services/local-stack` starts an embedded
 *                           PostgreSQL (PGlite) and an in-process event bus, then runs the Zabbix simulator,
 *                           AIOps engine, WebSocket gateway and the Next.js API in ONE Node process.
 *   RUNTIME_MODE=services – default; each service connects to real Kafka (or Event Hubs) and PostgreSQL.
 *
 * The local stack registers its resources on globalThis so the Next.js route handlers (compiled separately by
 * Next) reach the very same database and bus instances.
 */

export interface LocalQueryResult {
  rows: Record<string, unknown>[];
  rowCount: number;
}

/** Minimal SQL surface the embedded database must provide (PGlite adapter in services/local-stack). */
export interface LocalDatabase {
  query(text: string, params?: unknown[]): Promise<LocalQueryResult>;
  close(): Promise<void>;
}

export interface TopicStats {
  messages: number;
  /** Messages per second over the last minute. */
  rate: number;
  consumers: number;
  /** Handlers still processing (in-process "consumer lag"). */
  lag: number;
}

/** In-process replacement for Kafka: same topics, same keyed JSON messages, fan-out to every subscriber. */
export interface LocalBus {
  publish(topic: string, key: string, value: string): void;
  subscribe(topic: string, group: string, handler: (key: string, value: string) => Promise<void> | void): () => void;
  stats(): Record<string, TopicStats & { groups: string[] }>;
}

export interface LocalGatewayInfo {
  connections(): number;
  seq(tenantId: string): number;
  epoch: string;
  messagesOut(): number;
}

export interface LocalRuntime {
  db: LocalDatabase;
  bus: LocalBus;
  gateway?: LocalGatewayInfo;
  startedAt: number;
  /** Dev-only hooks used by the portal's developer tools (POST /api/dev/simulate). */
  dev?: {
    raiseProblem(opts?: { host?: string; severity?: number; name?: string; groups?: string[] }): Promise<void>;
    dropRealtime(): void;
  };
}

declare global {
  var __zabbixCnhLocal: LocalRuntime | undefined;
}

export const isLocalRuntime = () => process.env.RUNTIME_MODE === 'local';

export function registerLocalRuntime(rt: LocalRuntime) {
  globalThis.__zabbixCnhLocal = rt;
}

export function localRuntime(): LocalRuntime {
  const rt = globalThis.__zabbixCnhLocal;
  if (!rt) {
    throw new Error('RUNTIME_MODE=local but the local stack is not running. Start everything with "npm run dev".');
  }
  return rt;
}

/** Simple FIFO async lock: PGlite has one connection, so transactions must not interleave. */
export class AsyncLock {
  private tail: Promise<void> = Promise.resolve();

  acquire(): Promise<() => void> {
    let release!: () => void;
    const next = new Promise<void>((r) => (release = r));
    const ready = this.tail.then(() => release);
    this.tail = this.tail.then(() => next);
    return ready;
  }
}
