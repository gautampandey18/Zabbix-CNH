import { Kafka, logLevel, type Consumer, type Producer } from 'kafkajs';
import type { RealtimeMessage, TopicName } from '@zabbix-cnh/contracts';
import { config } from './config.js';
import { isLocalRuntime, localRuntime } from './runtime.js';

let kafka: Kafka | null = null;
let producer: Producer | null = null;

/** Works with a plain Kafka broker or the Azure Event Hubs Kafka endpoint (SASL PLAIN over TLS). */
export function getKafka(clientSuffix = ''): Kafka {
  kafka ??= new Kafka({
    clientId: `${config.kafka.clientId}${clientSuffix ? `-${clientSuffix}` : ''}`,
    brokers: config.kafka.brokers,
    ssl: config.kafka.ssl,
    sasl: config.kafka.sasl as never,
    logLevel: logLevel.WARN,
    retry: { initialRetryTime: 300, retries: 10 },
  });
  return kafka;
}

export async function getProducer(): Promise<Producer> {
  if (producer) return producer;
  const p = getKafka().producer({ allowAutoTopicCreation: false, idempotent: false });
  await p.connect();
  producer = p;
  return p;
}

/** Publish an already-serialised message. Local runtime: in-process bus; otherwise Kafka / Event Hubs. */
export async function publishRaw(topic: TopicName, key: string, value: string): Promise<void> {
  if (isLocalRuntime()) {
    localRuntime().bus.publish(topic, key, value);
    return;
  }
  const p = await getProducer();
  await p.send({ topic, messages: [{ key, value }] });
}

/** Publish a tenant-keyed JSON message (key = tenantId keeps per-tenant ordering). */
export async function publish(topic: TopicName, tenantId: string, value: unknown): Promise<void> {
  await publishRaw(topic, tenantId, JSON.stringify(value));
}

export function publishRealtime(topic: TopicName, msg: RealtimeMessage) {
  return publish(topic, msg.tenantId, msg);
}

export interface ConsumeOptions {
  topics: TopicName[];
  groupId: string;
  clientSuffix?: string;
  sessionTimeout?: number;
  /** Called once per message, in order per partition (per topic in local mode). */
  onMessage: (msg: { topic: string; key: string; value: string; offset: string }) => Promise<void>;
}

export interface ConsumerHandle {
  stop(): Promise<void>;
}

/** Subscribe to topics – Kafka consumer group, or the in-process bus in local mode. */
export async function consume(opts: ConsumeOptions): Promise<ConsumerHandle> {
  if (isLocalRuntime()) {
    const bus = localRuntime().bus;
    let offset = 0;
    const offs = opts.topics.map((topic) =>
      bus.subscribe(topic, opts.groupId, (key, value) =>
        opts.onMessage({ topic, key, value, offset: String(offset++) }),
      ),
    );
    return { stop: async () => offs.forEach((off) => off()) };
  }
  const consumer: Consumer = getKafka(opts.clientSuffix).consumer({
    groupId: opts.groupId,
    sessionTimeout: opts.sessionTimeout,
  });
  await consumer.connect();
  for (const topic of opts.topics) await consumer.subscribe({ topic, fromBeginning: false });
  await consumer.run({
    eachMessage: async ({ topic, message }) =>
      opts.onMessage({
        topic,
        key: message.key?.toString() ?? '',
        value: message.value?.toString() ?? '',
        offset: message.offset,
      }),
  });
  return { stop: () => consumer.disconnect().catch(() => undefined) };
}

export async function disconnectKafka() {
  await producer?.disconnect().catch(() => undefined);
  producer = null;
}
