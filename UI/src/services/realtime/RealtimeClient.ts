import type { RealtimeMessage, RealtimeTopic } from '@/types/domain';
import type { RealtimeStatus } from '@/store/uiSlice';
import { REALTIME, WS_CLOSE_CODES } from '@/constants';

type Handler = (msg: RealtimeMessage) => void;
type StatusListener = (status: RealtimeStatus) => void;
type ResyncListener = () => void;

/** Minimal surface of the browser WebSocket we rely on (lets tests inject a fake). */
export interface SocketLike {
  readyState: number;
  onopen: ((ev: unknown) => void) | null;
  onclose: ((ev: { code: number }) => void) | null;
  onmessage: ((ev: { data: string }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  send(data: string): void;
  close(code?: number): void;
}

export interface RealtimeOptions {
  url: string;
  getToken: () => Promise<string | null>;
  createSocket?: (url: string) => SocketLike;
  baseDelayMs?: number;
  maxDelayMs?: number;
  heartbeatMs?: number;
  random?: () => number;
}

const OPEN = REALTIME.SOCKET_OPEN;
export const CLOSE_UNAUTHORIZED = WS_CLOSE_CODES.UNAUTHORIZED;
export const CLOSE_FORBIDDEN_TENANT = WS_CLOSE_CODES.FORBIDDEN_TENANT;

const topicOf = (type: RealtimeMessage['type']): RealtimeTopic =>
  type.startsWith('problem')
    ? 'problems'
    : type.startsWith('incident')
      ? 'incidents'
      : type.startsWith('rca')
        ? 'rca'
        : 'summary';

/**
 * Resilient, tenant-aware client for the WebSocket gateway.
 *  1. sends {type:'auth', token, tenantId} as the first frame (token never in the URL)
 *  2. waits for {type:'ready', seq, epoch}, then (re)subscribes its topics
 *  3. after a reconnect asks to {type:'resume', since, epoch}; if the gateway can't
 *     fill the gap it answers 'resync' and listeners refetch over REST
 *  - drops frames for another tenant; exponential backoff with jitter; heartbeat ping
 */
export class RealtimeClient {
  private socket: SocketLike | null = null;
  private handlers = new Map<RealtimeTopic, Set<Handler>>();
  private statusListeners = new Set<StatusListener>();
  private resyncListeners = new Set<ResyncListener>();
  private status: RealtimeStatus = 'idle';
  private tenantId: string | null = null;
  private attempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private stopped = true;
  private ready = false;
  private lastSeq = 0;
  private epoch: string | null = null;
  private readonly opts: Required<RealtimeOptions>;

  constructor(options: RealtimeOptions) {
    this.opts = {
      createSocket: (url) => new WebSocket(url) as unknown as SocketLike,
      baseDelayMs: REALTIME.BASE_DELAY_MS,
      maxDelayMs: REALTIME.MAX_DELAY_MS,
      heartbeatMs: REALTIME.HEARTBEAT_MS,
      random: Math.random,
      ...options,
    };
  }

  /* ---------- lifecycle ---------- */

  start(tenantId: string | null) {
    this.tenantId = tenantId;
    if (!this.stopped) return;
    this.stopped = false;
    this.open();
  }

  stop() {
    this.stopped = true;
    this.clearTimers();
    this.socket?.close(WS_CLOSE_CODES.NORMAL);
    this.socket = null;
    this.setStatus('closed');
  }

  setTenant(tenantId: string | null) {
    if (tenantId === this.tenantId) return;
    this.tenantId = tenantId;
    this.lastSeq = 0; // sequence numbers are per tenant
    this.epoch = null;
    this.ready = false;
    if (this.socket?.readyState === OPEN) void this.authenticate();
  }

  getStatus(): RealtimeStatus {
    return this.status;
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  /** Called when live data may have been missed – refetch from REST. */
  onResync(listener: ResyncListener): () => void {
    this.resyncListeners.add(listener);
    return () => this.resyncListeners.delete(listener);
  }

  /* ---------- subscriptions ---------- */

  subscribe(topic: RealtimeTopic, handler: Handler): () => void {
    let set = this.handlers.get(topic);
    if (!set) {
      set = new Set();
      this.handlers.set(topic, set);
      if (this.ready) this.send({ type: 'subscribe', topic });
    }
    set.add(handler);
    return () => {
      const current = this.handlers.get(topic);
      if (!current) return;
      current.delete(handler);
      if (current.size === 0) {
        this.handlers.delete(topic);
        if (this.ready) this.send({ type: 'unsubscribe', topic });
      }
    };
  }

  /* ---------- internals ---------- */

  private open() {
    this.setStatus(this.attempt === 0 ? 'connecting' : 'reconnecting');
    this.ready = false;
    const socket = this.opts.createSocket(this.opts.url);
    this.socket = socket;

    // Events from a socket we have already replaced (reconnect, React StrictMode double start) are ignored –
    // otherwise a stale socket closing later would mark the live connection as closed.
    const current = () => this.socket === socket;
    socket.onopen = () => {
      if (!current()) return;
      this.attempt = 0;
      void this.authenticate();
    };
    socket.onmessage = (ev) => {
      if (current()) this.dispatch(ev.data);
    };
    socket.onclose = (ev) => {
      if (!current()) return;
      this.clearTimers();
      this.socket = null;
      this.ready = false;
      if (this.stopped || ev.code === CLOSE_UNAUTHORIZED || ev.code === CLOSE_FORBIDDEN_TENANT) {
        // 4401: let the HTTP 401 flow re-authenticate; 4403: tenant access removed.
        this.setStatus('closed');
        return;
      }
      this.scheduleReconnect();
    };
    socket.onerror = () => {
      /* onclose always follows */
    };
  }

  private async authenticate() {
    const token = await this.opts.getToken();
    this.send({ type: 'auth', token, tenantId: this.tenantId });
  }

  private onReady(seq: number, epoch: string) {
    const resumable = this.lastSeq > 0 && this.epoch === epoch;
    const gap = this.lastSeq > 0 && !resumable;
    this.ready = true;
    this.handlers.forEach((_set, topic) => this.send({ type: 'subscribe', topic }));
    if (resumable && seq > this.lastSeq) this.send({ type: 'resume', since: this.lastSeq, epoch });
    if (gap) this.resyncListeners.forEach((l) => l());
    this.epoch = epoch;
    if (!resumable) this.lastSeq = seq;
    this.setStatus('open');
    this.startHeartbeat();
  }

  private dispatch(raw: string) {
    let msg:
      | (RealtimeMessage & { seq?: number })
      | { type: 'ready' | 'resync'; tenantId: string; seq: number; epoch: string }
      | { type: 'pong' | 'error' };
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg.type === 'pong' || msg.type === 'error') return;
    if (msg.type === 'ready') return this.onReady(msg.seq, msg.epoch);
    if (msg.type === 'resync') {
      this.lastSeq = msg.seq;
      this.epoch = msg.epoch;
      this.resyncListeners.forEach((l) => l());
      return;
    }
    const m = msg as RealtimeMessage & { seq?: number };
    if (this.tenantId && m.tenantId !== this.tenantId) return; // stale frame from previous tenant
    if (typeof m.seq === 'number') {
      if (m.seq <= this.lastSeq) return; // duplicate after resume
      this.lastSeq = m.seq;
    }
    this.handlers.get(topicOf(m.type))?.forEach((h) => h(m));
  }

  nextDelay(): number {
    const exp = Math.min(this.opts.maxDelayMs, this.opts.baseDelayMs * 2 ** this.attempt);
    const jitter = 1 + (this.opts.random() * 2 - 1) * REALTIME.JITTER;
    return Math.round(exp * jitter);
  }

  private scheduleReconnect() {
    this.setStatus('reconnecting');
    const delay = this.nextDelay();
    this.attempt += 1;
    this.reconnectTimer = setTimeout(() => this.open(), delay);
  }

  private startHeartbeat() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = setInterval(() => this.send({ type: 'ping' }), this.opts.heartbeatMs);
  }

  private clearTimers() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.reconnectTimer = null;
    this.heartbeatTimer = null;
  }

  private send(payload: object) {
    if (this.socket?.readyState === OPEN) this.socket.send(JSON.stringify(payload));
  }

  private setStatus(status: RealtimeStatus) {
    if (status === this.status) return;
    this.status = status;
    this.statusListeners.forEach((l) => l(status));
  }
}
