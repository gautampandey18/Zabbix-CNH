/**
 * Zabbix-CNH mock API for front-end-only development (no Kafka / Postgres / Zabbix).
 * All sample data is read from the repo-level mock-data/ directory – this file holds behaviour only.
 *
 *   npm run dev:mock -w @zabbix-cnh/ui        → UI :3000 + this server :6201 (REST /api + WebSocket /ws)
 *   MOCK_ROLES=viewer npm run dev:mock ...    → try the read-only experience
 */
import { readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const here = path.dirname(fileURLToPath(import.meta.url));
const MOCK_DATA_DIR = process.env.MOCK_DATA_DIR ?? path.resolve(here, '../../mock-data');
const PORT = Number(process.env.MOCK_API_PORT ?? 6201);
const EVENT_INTERVAL_MS = 6000;
const LATENCY_MS = [80, 350];

const load = (file) => JSON.parse(readFileSync(path.join(MOCK_DATA_DIR, file), 'utf8'));
const SESSION = load('ui/session.json');
const HOST_GROUPS = load('zabbix/host-groups.json');
const TEMPLATES = load('zabbix/problem-templates.json');
const INCIDENTS = load('ui/incidents.json');
const RCA = load('ui/root-cause.json');

if (process.env.MOCK_ROLES) SESSION.tenants[0].roles = process.env.MOCK_ROLES.split(',');

/* ---------------- helpers ---------------- */
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const minsAgo = (m) => new Date(Date.now() - m * 60_000).toISOString();
const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(body === undefined ? '' : JSON.stringify(body));
};
async function readBody(req) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}
const series = (fromIso, points, gen) => {
  const from = new Date(fromIso).getTime();
  const step = (Date.now() - from) / points;
  return Array.from({ length: points + 1 }, (_, i) => {
    const t = from + i * step;
    return [new Date(t).toISOString(), Math.round(gen(t) * 100) / 100];
  });
};

/* ---------------- state per tenant (built from mock-data) ---------------- */
let seq = 1000;
function buildTenant(tenantId) {
  const hosts = [];
  HOST_GROUPS.filter((g) => g.tenantId === tenantId).forEach((g) =>
    g.hostPrefixes.forEach((prefix) => {
      for (let i = 1; i <= 3; i++) {
        const name = `${prefix}-${String(i).padStart(2, '0')}`;
        hosts.push({
          id: name,
          name,
          group: g.service,
          ip: `10.20.${hosts.length}.${10 + i}`,
          status: hosts.length % 11 === 3 ? 'down' : 'up',
          activeProblems: 0,
          cpuPct: Math.round(rnd(5, 97)),
          memPct: Math.round(rnd(20, 96)),
          lastSeen: minsAgo(1),
          service: g.service,
        });
      }
    }),
  );
  const newProblem = (host = pick(hosts), tpl = pick(TEMPLATES)) => ({
    id: String(++seq),
    eventId: String(seq),
    hostId: host.id,
    hostName: host.name,
    name: tpl.name,
    severity: tpl.severity,
    startedAt: minsAgo(rnd(1, 300)),
    acknowledged: Math.random() < 0.2,
    tags: { service: host.service },
    service: host.service,
  });
  const problems = hosts.length ? Array.from({ length: Math.round(hosts.length * 0.6) }, () => newProblem()) : [];
  const incidents = INCIDENTS.filter((i) => i.tenantId === tenantId).map((i) => ({
    ...i,
    createdAt: minsAgo(i.createdMinutesAgo),
    updatedAt: minsAgo(Math.min(5, i.createdMinutesAgo)),
    version: 1,
    timeline: i.timeline.map((e) => ({ at: minsAgo(e.minutesAgo), kind: e.kind, text: e.text, author: e.author })),
  }));
  return { hosts, problems, incidents, newProblem };
}
const DATA = Object.fromEntries(SESSION.tenants.map((t) => [t.id, buildTenant(t.id)]));
const recount = (d) =>
  d.hosts.forEach((h) => {
    h.activeProblems = d.problems.filter((p) => p.hostId === h.id).length;
  });
Object.values(DATA).forEach(recount);

const roleOf = (tenantId) => SESSION.tenants.find((t) => t.id === tenantId)?.roles ?? [];
const can = (tenantId, minRole) => {
  const rank = { viewer: 0, operator: 1, engineer: 2, tenant_admin: 3, platform_admin: 4 };
  return roleOf(tenantId).some((r) => rank[r] >= rank[minRole]);
};

function summary(d, from) {
  const bySeverity = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  d.problems.forEach((p) => {
    bySeverity[p.severity] += 1;
  });
  return {
    hostsTotal: d.hosts.length,
    hostsDown: d.hosts.filter((h) => h.status === 'down').length,
    activeProblems: d.problems.length,
    problemsBySeverity: bySeverity,
    availabilityPct: 99.71,
    availabilityTrend: series(from, 48, (t) => 99.6 + Math.sin(t / 3.6e6) * 0.3),
  };
}
function incidentDetail(d, inc) {
  const problems = d.problems
    .filter((p) => inc.affectedServices.includes(p.service))
    .slice(0, inc.correlatedProblemCount);
  return {
    ...inc,
    problems,
    assignees: SESSION.assignees,
    summary: `${inc.correlatedProblemCount} Zabbix problems across ${inc.affectedServices.join(' and ')} were grouped by topology and timing.`,
  };
}
function correlation(d, inc) {
  const det = incidentDetail(d, inc);
  const nodes = inc.affectedServices.map((s) => ({ id: `svc:${s}`, label: s, kind: 'service' }));
  const edges = [];
  det.problems.forEach((p, i) => {
    if (!nodes.some((n) => n.id === `host:${p.hostId}`)) {
      nodes.push({ id: `host:${p.hostId}`, label: p.hostName, kind: 'host' });
      edges.push({ source: `host:${p.hostId}`, target: `svc:${p.service}`, weight: 0.9, reason: 'topology' });
    }
    nodes.push({ id: `p:${p.id}`, label: p.name.slice(0, 32), kind: 'problem', severity: p.severity });
    edges.push({ source: `p:${p.id}`, target: `host:${p.hostId}`, weight: 1, reason: 'topology' });
    if (i > 0)
      edges.push({ source: `p:${p.id}`, target: `p:${det.problems[i - 1].id}`, weight: 0.6, reason: 'temporal' });
  });
  return { incidentId: inc.id, nodes, edges: edges.filter((e) => nodes.some((n) => n.id === e.target)) };
}

/* ---------------- REST ---------------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;
  await new Promise((r) => setTimeout(r, rnd(...LATENCY_MS)));

  if (!req.headers.authorization?.startsWith('Bearer ')) return json(res, 401, { message: 'Missing bearer token' });
  if (p === '/api/me') {
    const me = { ...SESSION };
    delete me.assignees;
    return json(res, 200, me);
  }
  const tenantId = req.headers['x-tenant-id'];
  const d = DATA[tenantId];
  if (!d) return json(res, 403, { message: 'You are not a member of this tenant.' });
  const from = url.searchParams.get('from') ?? minsAgo(1440);
  let m;

  if (p === '/api/monitoring/summary') return json(res, 200, summary(d, from));
  if (p === '/api/monitoring/hosts') return json(res, 200, d.hosts);
  if ((m = p.match(/^\/api\/monitoring\/hosts\/([^/]+)$/))) {
    const h = d.hosts.find((x) => x.id === decodeURIComponent(m[1]));
    return h ? json(res, 200, h) : json(res, 404, { message: 'Host not found' });
  }
  if ((m = p.match(/^\/api\/monitoring\/hosts\/([^/]+)\/metrics$/))) {
    return json(res, 200, [
      {
        itemKey: 'system.cpu.util',
        label: 'CPU utilization',
        unit: '%',
        points: series(from, 240, (t) => 45 + Math.sin(t / 9e5) * 25),
      },
      {
        itemKey: 'vm.memory.utilization',
        label: 'Memory utilization',
        unit: '%',
        points: series(from, 240, () => rnd(60, 80)),
      },
      {
        itemKey: 'net.if.in["eth0"]',
        label: 'Interface eth0: Bits received',
        unit: ' bps',
        points: series(from, 240, (t) => 1.2e8 + Math.cos(t / 6e5) * 4e7),
      },
    ]);
  }
  if (p === '/api/monitoring/problems') {
    const min = Number(url.searchParams.get('minSeverity') ?? 0);
    const hostId = url.searchParams.get('hostId');
    const unack = url.searchParams.get('unacknowledged') === 'true';
    return json(
      res,
      200,
      d.problems.filter((x) => x.severity >= min && (!hostId || x.hostId === hostId) && (!unack || !x.acknowledged)),
    );
  }
  if ((m = p.match(/^\/api\/monitoring\/problems\/([^/]+)\/ack$/)) && req.method === 'POST') {
    if (!can(tenantId, 'operator'))
      return json(res, 403, { message: 'Your role in this tenant does not allow this action.' });
    const body = await readBody(req);
    if (String(body.message ?? '').trim().length < 5)
      return json(res, 400, {
        message: 'Validation failed',
        fieldErrors: { message: 'Enter at least 5 characters so the team knows what is happening.' },
      });
    const prob = d.problems.find((x) => x.id === m[1]);
    if (!prob) return json(res, 404, { message: 'Problem not found or already resolved' });
    if (prob.acknowledged) return json(res, 409, { message: 'Already acknowledged by someone else.' });
    prob.acknowledged = true;
    broadcast(tenantId, { type: 'problem.updated', tenantId, payload: prob });
    return json(res, 204);
  }
  if (p === '/api/aiops/incidents') {
    const status = url.searchParams.get('status') ?? 'active';
    const minSev = Number(url.searchParams.get('minSeverity') ?? 0);
    return json(
      res,
      200,
      d.incidents.filter(
        (i) => (status === 'active' ? i.status !== 'resolved' : i.status === status) && i.severity >= minSev,
      ),
    );
  }
  if (p === '/api/aiops/incidents/counts') {
    const c = { open: 0, investigating: 0, mitigated: 0, resolved: 0 };
    d.incidents.forEach((i) => {
      c[i.status] += 1;
    });
    return json(res, 200, { ...c, active: c.open + c.investigating + c.mitigated });
  }
  if (p === '/api/search') {
    const q = String(url.searchParams.get('q') ?? '')
      .trim()
      .slice(0, 100)
      .toLowerCase();
    if (q.length < 2) return json(res, 200, { query: q, hosts: [], problems: [], incidents: [] });
    const has = (...xs) =>
      xs.some((x) =>
        String(x ?? '')
          .toLowerCase()
          .includes(q),
      );
    return json(res, 200, {
      query: url.searchParams.get('q').trim().slice(0, 100),
      hosts: d.hosts.filter((h) => has(h.name, h.ip, h.group)).slice(0, 5),
      problems: d.problems.filter((x) => has(x.name, x.hostName, x.service)).slice(0, 5),
      incidents:
        can(tenantId, 'operator') || can(tenantId, 'engineer')
          ? d.incidents.filter((i) => has(i.id, i.title, i.affectedServices.join(' '))).slice(0, 5)
          : [],
    });
  }
  if (p === '/api/notifications') {
    const items = [
      ...d.problems
        .filter((x) => x.severity >= 3)
        .map((x) => ({
          id: `problem:${x.id}`,
          kind: 'problem',
          severity: x.severity,
          title: `${['Not classified', 'Information', 'Warning', 'Average', 'High', 'Disaster'][x.severity]}: ${x.name}`,
          subtitle: x.hostName,
          at: x.startedAt,
          target: { type: 'host', id: x.hostId },
        })),
      ...d.incidents.map((i) => ({
        id: `incident:${i.id}`,
        kind: 'incident',
        severity: i.severity,
        title: `Incident ${i.id} opened by the correlation engine`,
        subtitle: i.title,
        at: i.createdAt,
        target: { type: 'incident', id: i.id },
      })),
    ];
    return json(res, 200, items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30));
  }
  if (p === '/api/platform/integrations') {
    const topics = [
      'zabbix.events.raw',
      'zabbix.metrics.raw',
      'aiops.problems',
      'aiops.incidents',
      'aiops.rca',
      'aiops.summary',
      'portal.actions',
    ];
    return json(res, 200, {
      runtime: 'local',
      checkedAt: new Date().toISOString(),
      zabbix: {
        ok: true,
        endpoint: 'mock (UI-only mock API)',
        version: '7.0.6',
        latencyMs: Math.round(rnd(3, 20)),
        hostGroups: new Set(d.hosts.map((h) => h.group)).size,
      },
      kafka: {
        ok: true,
        transport: 'in-process',
        brokers: [],
        topics: topics.map((name) => ({
          name,
          partitions: null,
          consumerGroups: name.startsWith('aiops')
            ? ['ws-gateway-mock']
            : name === 'zabbix.events.raw'
              ? ['aiops-engine']
              : [],
          messagesPerSec: Math.round(rnd(0, 3) * 100) / 100,
          lag: Math.round(rnd(0, 5)),
          totalMessages: Math.round(rnd(10, 500)),
        })),
      },
      realtime: {
        ok: true,
        endpoint: '/ws',
        connections: sessions.size,
        epoch: EPOCH,
        lastSequence: seqs.get(tenantId) ?? 0,
        messagesSent: 0,
      },
      itsm: {
        ok: true,
        endpoint: 'mock (UI-only mock API)',
        latencyMs: Math.round(rnd(3, 20)),
        minSeverity: 4,
        tickets: 2,
        openTickets: 1,
        recent: [
          {
            number: 'INC10002',
            correlationId: 'INC-1042',
            priority: 'P1',
            state: 'New',
            updatedAt: new Date().toISOString(),
          },
          {
            number: 'INC10001',
            correlationId: 'INC-1041',
            priority: 'P2',
            state: 'Resolved',
            updatedAt: new Date(Date.now() - 3_600_000).toISOString(),
          },
        ],
      },
    });
  }
  if (p === '/api/platform/integrations/test' && req.method === 'POST') {
    const body = await readBody(req);
    const msg = {
      zabbix: 'Connected · Zabbix 7.0.6 (mock) · API token accepted',
      kafka: 'In-process event bus (mock API)',
      realtime: `Gateway healthy · ${sessions.size} open connections`,
      itsm: 'Connected · mock ITSM · API token accepted',
    }[body.target];
    return msg
      ? json(res, 200, { target: body.target, ok: true, latencyMs: Math.round(rnd(5, 40)), message: msg })
      : json(res, 400, { message: 'target must be zabbix, kafka, realtime or itsm' });
  }
  if (p === '/api/dev/simulate' && req.method === 'POST') {
    const body = await readBody(req);
    if (body.action === 'drop-realtime') {
      for (const ws of sessions.keys()) ws.close(1012, 'restarting');
      return json(res, 200, { ok: true, message: 'All WebSocket connections closed – clients reconnect and resume.' });
    }
    if (body.action === 'raise-problem') {
      const prob = {
        ...d.newProblem(),
        severity: Number(body.severity ?? 4),
        startedAt: new Date().toISOString(),
        acknowledged: false,
      };
      d.problems.unshift(prob);
      broadcast(tenantId, { type: 'problem.created', tenantId, payload: prob });
      return json(res, 200, {
        ok: true,
        message: 'Synthetic Zabbix problem raised – watch it arrive over the live stream.',
      });
    }
    return json(res, 400, { message: 'action must be raise-problem or drop-realtime' });
  }
  if ((m = p.match(/^\/api\/aiops\/incidents\/([^/]+)$/))) {
    const inc = d.incidents.find((x) => x.id === m[1]);
    if (!inc) return json(res, 404, { message: 'Incident not found' });
    if (req.method === 'PATCH') {
      if (!can(tenantId, 'operator'))
        return json(res, 403, { message: 'Your role in this tenant does not allow this action.' });
      const body = await readBody(req);
      if (body.version !== inc.version)
        return json(res, 409, { message: 'Someone changed this incident. Reload to see the latest version.' });
      if (body.status === 'resolved' && (!body.rootCauseId || String(body.resolutionNote ?? '').trim().length < 20)) {
        return json(res, 400, {
          message: 'Validation failed',
          fieldErrors: { resolutionNote: 'Describe the fix in at least 20 characters.' },
        });
      }
      if (body.status)
        inc.timeline.push({
          at: new Date().toISOString(),
          kind: 'status',
          text: `Status changed to ${body.status}`,
          author: SESSION.name,
        });
      if (body.status) inc.status = body.status;
      if (body.assignee !== undefined) inc.assignee = body.assignee || undefined;
      if (body.status === 'resolved')
        Object.assign(inc, { resolvedAt: new Date().toISOString(), activeProblemCount: 0 });
      Object.assign(inc, { updatedAt: new Date().toISOString(), version: inc.version + 1 });
      broadcast(tenantId, { type: 'incident.updated', tenantId, payload: inc });
      return json(res, 200, inc);
    }
    return json(res, 200, incidentDetail(d, inc));
  }
  if ((m = p.match(/^\/api\/aiops\/incidents\/([^/]+)\/comments$/)) && req.method === 'POST') {
    const inc = d.incidents.find((x) => x.id === m[1]);
    const body = await readBody(req);
    if (!String(body.text ?? '').trim())
      return json(res, 400, { message: 'Validation failed', fieldErrors: { text: 'Comment is empty.' } });
    inc?.timeline.push({ at: new Date().toISOString(), kind: 'comment', text: body.text.trim(), author: SESSION.name });
    return json(res, 201);
  }
  if ((m = p.match(/^\/api\/aiops\/incidents\/([^/]+)\/correlation$/))) {
    const inc = d.incidents.find((x) => x.id === m[1]);
    return inc ? json(res, 200, correlation(d, inc)) : json(res, 404, { message: 'Incident not found' });
  }
  if ((m = p.match(/^\/api\/aiops\/incidents\/([^/]+)\/root-cause(\/feedback)?$/))) {
    if (m[2]) {
      await readBody(req);
      return json(res, 204);
    }
    return json(res, 200, { incidentId: m[1], generatedAt: minsAgo(80), ...RCA });
  }
  return json(res, 404, { message: `No mock for ${req.method} ${p}` });
});

/* ---------------- WebSocket (same protocol as services/ws-gateway) ---------------- */
const wss = new WebSocketServer({ server, path: '/ws' });
const sessions = new Map();
const seqs = new Map();
const EPOCH = `mock-${Date.now().toString(36)}`;
const topicOf = (type) =>
  type.startsWith('problem')
    ? 'problems'
    : type.startsWith('incident')
      ? 'incidents'
      : type.startsWith('rca')
        ? 'rca'
        : 'summary';

function broadcast(tenantId, msg) {
  const next = (seqs.get(tenantId) ?? 0) + 1;
  seqs.set(tenantId, next);
  for (const [ws, s] of sessions) {
    if (s.tenantId === tenantId && s.topics.has(topicOf(msg.type)) && ws.readyState === 1)
      ws.send(JSON.stringify({ ...msg, seq: next }));
  }
}

wss.on('connection', (ws) => {
  const s = { tenantId: null, topics: new Set(), authed: false };
  sessions.set(ws, s);
  ws.on('message', (raw) => {
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (m.type === 'auth') {
      if (!m.token) return ws.close(4401, 'unauthorized');
      if (!DATA[m.tenantId]) return ws.close(4403, 'forbidden tenant');
      Object.assign(s, { authed: true, tenantId: m.tenantId });
      ws.send(JSON.stringify({ type: 'ready', tenantId: m.tenantId, seq: seqs.get(m.tenantId) ?? 0, epoch: EPOCH }));
    } else if (!s.authed) ws.close(4401, 'unauthorized');
    else if (m.type === 'subscribe') s.topics.add(m.topic);
    else if (m.type === 'unsubscribe') s.topics.delete(m.topic);
    else if (m.type === 'ping') ws.send(JSON.stringify({ type: 'pong' }));
    else if (m.type === 'resume')
      ws.send(JSON.stringify({ type: 'resync', tenantId: s.tenantId, seq: seqs.get(s.tenantId) ?? 0, epoch: EPOCH }));
  });
  ws.on('close', () => sessions.delete(ws));
});

// Simulated Zabbix event stream
setInterval(() => {
  for (const [tenantId, d] of Object.entries(DATA)) {
    if (!d.hosts.length) continue;
    if (Math.random() < 0.5) {
      const prob = { ...d.newProblem(), startedAt: new Date().toISOString(), acknowledged: false };
      d.problems.unshift(prob);
      broadcast(tenantId, { type: 'problem.created', tenantId, payload: prob });
    } else if (d.problems.length > 5) {
      const prob = d.problems.pop();
      broadcast(tenantId, {
        type: 'problem.resolved',
        tenantId,
        payload: { id: prob.id, resolvedAt: new Date().toISOString() },
      });
    }
    recount(d);
    broadcast(tenantId, { type: 'summary.updated', tenantId, payload: { activeProblems: d.problems.length } });
  }
}, EVENT_INTERVAL_MS);

server.listen(PORT, () => console.warn(`Zabbix-CNH mock API on http://localhost:${PORT}/api (data: ${MOCK_DATA_DIR})`));
