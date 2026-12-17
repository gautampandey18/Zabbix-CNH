import {
  hasPermission,
  realtimeTopicOf,
  type Permission,
  type RealtimeMessage,
  type RealtimeTopic,
  type Role,
  type ServerFrame,
} from '@zabbix-cnh/contracts';

/**
 * Transport-agnostic fan-out hub (unit-tested without sockets or Kafka).
 *  - per-tenant monotonically increasing seq + ring buffer for resume after reconnect
 *  - delivers a message only to sessions of the same tenant that subscribed to its topic
 *    AND whose role in that tenant grants the topic's permission
 */
export interface HubSession {
  id: string;
  tenantId: string | null;
  roles: Role[];
  topics: Set<RealtimeTopic>;
  send(frame: ServerFrame): void;
}

export const TOPIC_PERMISSION: Record<RealtimeTopic, Permission> = {
  problems: 'monitoring:read',
  summary: 'monitoring:read',
  incidents: 'incidents:read',
  rca: 'rca:read',
};

export function canSubscribe(roles: Role[], topic: RealtimeTopic): boolean {
  return hasPermission(roles, TOPIC_PERMISSION[topic]);
}

type Framed = RealtimeMessage & { seq: number };

export class Hub {
  readonly epoch: string;
  private sessions = new Set<HubSession>();
  private seq = new Map<string, number>();
  private buffers = new Map<string, Framed[]>();

  constructor(
    private bufferSize = 2000,
    epoch = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
  ) {
    this.epoch = epoch;
  }

  add(s: HubSession) {
    this.sessions.add(s);
  }
  remove(s: HubSession) {
    this.sessions.delete(s);
  }
  get size() {
    return this.sessions.size;
  }
  currentSeq(tenantId: string) {
    return this.seq.get(tenantId) ?? 0;
  }

  private deliverable(s: HubSession, m: RealtimeMessage) {
    const topic = realtimeTopicOf(m.type);
    return s.tenantId === m.tenantId && s.topics.has(topic) && canSubscribe(s.roles, topic);
  }

  publish(m: RealtimeMessage): number {
    const next = this.currentSeq(m.tenantId) + 1;
    this.seq.set(m.tenantId, next);
    const framed: Framed = { ...m, seq: next } as Framed;
    const buf = this.buffers.get(m.tenantId) ?? [];
    buf.push(framed);
    if (buf.length > this.bufferSize) buf.splice(0, buf.length - this.bufferSize);
    this.buffers.set(m.tenantId, buf);
    let delivered = 0;
    for (const s of this.sessions) {
      if (this.deliverable(s, m)) {
        s.send(framed);
        delivered++;
      }
    }
    return delivered;
  }

  /** Replays frames after `since`; returns false (and sends resync) if the gap can't be filled. */
  resume(s: HubSession, since: number, epoch: string): boolean {
    if (!s.tenantId) return false;
    const current = this.currentSeq(s.tenantId);
    const buf = this.buffers.get(s.tenantId) ?? [];
    const oldest = buf[0]?.seq ?? current + 1;
    if (epoch !== this.epoch || since > current || (since < oldest - 1 && current > 0)) {
      s.send({ type: 'resync', tenantId: s.tenantId, seq: current, epoch: this.epoch });
      return false;
    }
    buf.filter((f) => f.seq > since && this.deliverable(s, f)).forEach((f) => s.send(f));
    return true;
  }
}
