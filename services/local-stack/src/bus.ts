import type { LocalBus, TopicStats } from '@zabbix-cnh/server-common';

type Handler = (key: string, value: string) => Promise<void> | void;

interface Subscriber {
  group: string;
  handler: Handler;
  /** Messages are processed one at a time per subscriber – same ordering guarantee as a Kafka partition. */
  queue: Promise<void>;
  pending: number;
}

const RATE_WINDOW_MS = 60_000;

/**
 * In-process stand-in for Kafka used by the local stack.
 * Every subscriber (≈ consumer group) receives every message of its topic, in publish order.
 */
export class InProcessBus implements LocalBus {
  private subs = new Map<string, Set<Subscriber>>();
  private counts = new Map<string, number>();
  private recent = new Map<string, number[]>();

  constructor(private onError: (topic: string, err: unknown) => void = () => undefined) {}

  publish(topic: string, key: string, value: string): void {
    this.counts.set(topic, (this.counts.get(topic) ?? 0) + 1);
    const now = Date.now();
    const times = (this.recent.get(topic) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
    times.push(now);
    this.recent.set(topic, times);
    for (const s of this.subs.get(topic) ?? []) {
      s.pending++;
      s.queue = s.queue
        .then(() => s.handler(key, value))
        .catch((err) => this.onError(topic, err))
        .finally(() => {
          s.pending--;
        });
    }
  }

  subscribe(topic: string, group: string, handler: Handler): () => void {
    const s: Subscriber = { group, handler, queue: Promise.resolve(), pending: 0 };
    if (!this.subs.has(topic)) this.subs.set(topic, new Set());
    this.subs.get(topic)!.add(s);
    return () => this.subs.get(topic)?.delete(s);
  }

  stats(): Record<string, TopicStats & { groups: string[] }> {
    const now = Date.now();
    const topics = new Set([...this.counts.keys(), ...this.subs.keys()]);
    const out: Record<string, TopicStats & { groups: string[] }> = {};
    for (const t of topics) {
      const subs = [...(this.subs.get(t) ?? [])];
      const recent = (this.recent.get(t) ?? []).filter((x) => now - x < RATE_WINDOW_MS);
      out[t] = {
        messages: this.counts.get(t) ?? 0,
        rate: Math.round((recent.length / (RATE_WINDOW_MS / 1000)) * 100) / 100,
        consumers: subs.length,
        lag: subs.reduce((n, s) => n + s.pending, 0),
        groups: [...new Set(subs.map((s) => s.group))],
      };
    }
    return out;
  }
}
