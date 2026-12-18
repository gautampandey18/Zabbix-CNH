import {
  TOPICS,
  type ConnectionTestResult,
  type IntegrationTarget,
  type IntegrationsStatus,
  type TopicStatus,
} from '@zabbix-cnh/contracts';
import {
  config,
  db,
  getKafka,
  getTenantHostGroups,
  isLocalRuntime,
  ITSM_CLOSED_STATES,
  itsmCall,
  localRuntime,
  type ItsmTicket,
  type TenantContext,
} from '@zabbix-cnh/server-common';
import { PLATFORM } from '@/constants';
import { zabbixCall } from '@/core/zabbix/zabbix.client';

const ALL_TOPICS = Object.values(TOPICS);
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function timed<T>(fn: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const started = Date.now();
  const value = await fn();
  return { value, ms: Date.now() - started };
}

/* ---------------- Zabbix ---------------- */

async function zabbixStatus(tenantId: string): Promise<IntegrationsStatus['zabbix']> {
  const hostGroups = (await getTenantHostGroups(tenantId)).length;
  try {
    const { value, ms } = await timed(() => zabbixCall<string>('apiinfo.version'));
    return { ok: true, endpoint: config.zabbix.url, version: value, latencyMs: ms, hostGroups };
  } catch (e) {
    return { ok: false, endpoint: config.zabbix.url, version: null, latencyMs: null, hostGroups, error: errorText(e) };
  }
}

/* ---------------- Kafka / event bus ---------------- */

/** Previous high-water marks, to turn offsets into messages per second between two calls. */
const lastOffsets = new Map<string, { total: number; at: number }>();

function groupsFor(topic: string, allGroups: string[]): string[] {
  if (topic === TOPICS.zabbixEvents) return allGroups.filter((g) => g === PLATFORM.ENGINE_GROUP);
  if (topic === TOPICS.zabbixMetrics) return allGroups.filter((g) => g === PLATFORM.ANOMALY_GROUP);
  if (topic === TOPICS.actions) return [];
  return allGroups.filter(
    (g) => g.startsWith(PLATFORM.GATEWAY_GROUP_PREFIX) || (topic === TOPICS.incidents && g === PLATFORM.ITSM_GROUP),
  );
}

async function kafkaTopics(): Promise<TopicStatus[]> {
  const admin = getKafka('portal-admin').admin();
  await admin.connect();
  try {
    const meta = await admin.fetchTopicMetadata({ topics: ALL_TOPICS });
    const groups = (await admin.listGroups()).groups.map((g) => g.groupId);
    const out: TopicStatus[] = [];
    for (const t of meta.topics) {
      const offsets = await admin.fetchTopicOffsets(t.name);
      const high = new Map(offsets.map((o) => [o.partition, Number(o.high)]));
      const total = [...high.values()].reduce((a, b) => a + b, 0);
      const prev = lastOffsets.get(t.name);
      const now = Date.now();
      lastOffsets.set(t.name, { total, at: now });
      const rate = prev && now > prev.at ? Math.max(0, ((total - prev.total) / (now - prev.at)) * 1000) : null;
      const topicGroups = groupsFor(t.name, groups);
      let lag: number | null = null;
      for (const groupId of topicGroups) {
        const [committed] = await admin.fetchOffsets({ groupId, topics: [t.name] });
        const groupLag = (committed?.partitions ?? []).reduce((sum, p) => {
          const c = Number(p.offset);
          return sum + Math.max(0, (high.get(p.partition) ?? 0) - (c < 0 ? 0 : c));
        }, 0);
        lag = Math.max(lag ?? 0, groupLag);
      }
      out.push({
        name: t.name,
        partitions: t.partitions.length,
        consumerGroups: topicGroups,
        messagesPerSec: rate === null ? null : Math.round(rate * 100) / 100,
        lag,
        totalMessages: total,
      });
    }
    return out;
  } finally {
    await admin.disconnect().catch(() => undefined);
  }
}

async function kafkaStatus(): Promise<IntegrationsStatus['kafka']> {
  if (isLocalRuntime()) {
    const stats = localRuntime().bus.stats();
    return {
      ok: true,
      transport: 'in-process',
      brokers: [],
      topics: ALL_TOPICS.map((name) => {
        const s = stats[name];
        return {
          name,
          partitions: null,
          consumerGroups: s?.groups ?? [],
          messagesPerSec: s?.rate ?? 0,
          lag: s?.lag ?? 0,
          totalMessages: s?.messages ?? 0,
        };
      }),
    };
  }
  try {
    return { ok: true, transport: 'kafka', brokers: config.kafka.brokers, topics: await kafkaTopics() };
  } catch (e) {
    return { ok: false, transport: 'kafka', brokers: config.kafka.brokers, topics: [], error: errorText(e) };
  }
}

/* ---------------- WebSocket gateway ---------------- */

interface GatewayHealth {
  connections: number;
  epoch: string;
  messagesOut: number;
  seq?: number;
}

async function gatewayHealth(tenantId: string): Promise<GatewayHealth> {
  if (isLocalRuntime() && localRuntime().gateway) {
    const g = localRuntime().gateway!;
    return { connections: g.connections(), epoch: g.epoch, messagesOut: g.messagesOut(), seq: g.seq(tenantId) };
  }
  const url = new URL(PLATFORM.WS_HEALTH_URL);
  url.searchParams.set('tenantId', tenantId);
  const res = await fetch(url, { signal: AbortSignal.timeout(PLATFORM.CHECK_TIMEOUT_MS), cache: 'no-store' });
  if (!res.ok) throw new Error(`gateway health returned HTTP ${res.status}`);
  return (await res.json()) as GatewayHealth;
}

async function realtimeStatus(tenantId: string): Promise<IntegrationsStatus['realtime']> {
  try {
    const h = await gatewayHealth(tenantId);
    return {
      ok: true,
      endpoint: PLATFORM.WS_PUBLIC_URL,
      connections: h.connections,
      epoch: h.epoch,
      lastSequence: h.seq ?? null,
      messagesSent: h.messagesOut,
    };
  } catch (e) {
    return {
      ok: false,
      endpoint: PLATFORM.WS_PUBLIC_URL,
      connections: null,
      epoch: null,
      lastSequence: null,
      messagesSent: null,
      error: errorText(e),
    };
  }
}

/* ---------------- ITSM ---------------- */

async function itsmStatus(tenantId: string): Promise<IntegrationsStatus['itsm']> {
  const base = { endpoint: config.itsm.url, minSeverity: config.itsm.minSeverity };
  try {
    // ponytail: reads every ticket and every incident id of the tenant on each poll – fine for a POC.
    // A real ITSM tool: filter server-side (e.g. by company / assignment group = tenant).
    const [{ value: all, ms }, { rows }] = await Promise.all([
      timed(() => itsmCall<ItsmTicket[]>('/tickets')),
      db().query<{ id: string }>('SELECT id FROM incidents WHERE tenant_id = $1', [tenantId]),
    ]);
    const mine = new Set(rows.map((r) => r.id));
    // Only this tenant's tickets – another tenant's ticket numbers or counts must not show.
    const tickets = all.filter((t) => mine.has(t.correlationId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return {
      ok: true,
      ...base,
      latencyMs: ms,
      tickets: tickets.length,
      openTickets: tickets.filter((t) => !ITSM_CLOSED_STATES.includes(t.state)).length,
      recent: tickets
        .slice(0, PLATFORM.RECENT_TICKETS)
        .map(({ number, correlationId, priority, state, updatedAt }) => ({
          number,
          correlationId,
          priority,
          state,
          updatedAt,
        })),
    };
  } catch (e) {
    return { ok: false, ...base, latencyMs: null, tickets: null, openTickets: null, recent: [], error: errorText(e) };
  }
}

/* ---------------- public ---------------- */

export async function integrationsStatus(t: TenantContext): Promise<IntegrationsStatus> {
  const [zabbix, kafka, realtime, itsm] = await Promise.all([
    zabbixStatus(t.tenantId),
    kafkaStatus(),
    realtimeStatus(t.tenantId),
    itsmStatus(t.tenantId),
  ]);
  return {
    runtime: isLocalRuntime() ? 'local' : 'services',
    checkedAt: new Date().toISOString(),
    zabbix,
    kafka,
    realtime,
    itsm,
  };
}

export const isIntegrationTarget = (v: unknown): v is IntegrationTarget =>
  v === 'zabbix' || v === 'kafka' || v === 'realtime' || v === 'itsm';

/** "Test connection" buttons: a real round trip to the dependency, with a human-readable result. */
export async function testConnection(t: TenantContext, target: IntegrationTarget): Promise<ConnectionTestResult> {
  const started = Date.now();
  const done = (ok: boolean, message: string): ConnectionTestResult => ({
    target,
    ok,
    latencyMs: Date.now() - started,
    message,
  });
  try {
    if (target === 'zabbix') {
      const version = await zabbixCall<string>('apiinfo.version');
      // apiinfo.version needs no auth – a second call proves the API token is accepted.
      await zabbixCall('hostgroup.get', { output: ['groupid'], limit: 1 });
      return done(true, `Connected in ${Date.now() - started} ms · Zabbix ${version} · API token accepted`);
    }
    if (target === 'kafka') {
      if (isLocalRuntime()) {
        const stats = localRuntime().bus.stats();
        const consumers = Object.values(stats).reduce((n, s) => n + s.consumers, 0);
        return done(
          true,
          `In-process event bus (local runtime) · ${Object.keys(stats).length} active topics · ${consumers} consumers`,
        );
      }
      const admin = getKafka('portal-admin').admin();
      await admin.connect();
      try {
        const cluster = await admin.describeCluster();
        const meta = await admin.fetchTopicMetadata({ topics: ALL_TOPICS });
        const leaderless = meta.topics.flatMap((tp) => tp.partitions).filter((p) => p.leader < 0).length;
        return leaderless
          ? done(false, `${cluster.brokers.length} brokers reachable · ${leaderless} partitions have no leader`)
          : done(
              true,
              `${cluster.brokers.length} brokers reachable · all ${meta.topics.length} topics have a leader for every partition`,
            );
      } finally {
        await admin.disconnect().catch(() => undefined);
      }
    }
    if (target === 'itsm') {
      // The mock and real ITSM APIs reject a wrong token, so an empty search proves endpoint + token.
      await itsmCall('/tickets?correlationId=connection-test');
      return done(true, `Connected in ${Date.now() - started} ms · ITSM API token accepted`);
    }
    const h = await gatewayHealth(t.tenantId);
    return done(true, `Gateway healthy · ${h.connections} open connections · epoch ${h.epoch}`);
  } catch (e) {
    return done(false, errorText(e));
  }
}
