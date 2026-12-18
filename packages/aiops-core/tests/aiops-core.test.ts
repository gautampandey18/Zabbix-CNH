import type { Problem, ZabbixStreamEvent } from '@zabbix-cnh/contracts';
import { serviceOf, tenantForGroups, toProblem } from '../src/enrich.js';
import { correlate, incidentSummary } from '../src/correlate.js';
import { analyzeRootCause } from '../src/rca.js';
import { buildCorrelationGraph } from '../src/graph.js';
import { availability } from '../src/availability.js';
import { ANOMALY, observe, type Baseline } from '../src/anomaly.js';

const T0 = Date.parse('2026-12-09T08:00:00Z');
const at = (min: number) => new Date(T0 + min * 60_000).toISOString();
const P = (id: string, hostId: string, service: string, name: string, severity: number, min: number): Problem => ({
  id,
  eventId: id,
  hostId,
  hostName: hostId,
  name,
  severity: severity as Problem['severity'],
  startedAt: at(min),
  acknowledged: false,
  tags: {},
  service,
});

test('enrichment maps host groups to tenant and service', () => {
  const e: ZabbixStreamEvent = {
    clock: T0 / 1000,
    ns: 0,
    value: 1,
    eventid: 7,
    name: 'x',
    severity: 4,
    hosts: [{ host: 'erp-db-01', name: 'erp-db-01' }],
    groups: ['AGRI/ERP'],
    tags: [],
  };
  expect(tenantForGroups(e.groups, new Map([['AGRI/ERP', 'cnh-agri']]))).toBe('cnh-agri');
  expect(tenantForGroups(['OTHER'], new Map([['AGRI/ERP', 'cnh-agri']]))).toBe(null);
  expect(serviceOf(e)).toBe('ERP');
  expect(serviceOf({ ...e, tags: [{ tag: 'service', value: 'Dealer Portal' }] })).toBe('Dealer Portal');
  expect(toProblem(e).hostId).toBe('erp-db-01');
});

test('correlation attaches same-service problems within the window', () => {
  const open = [
    { id: 'INC-1', lastActivityAt: at(0), problems: [P('1', 'erp-db-01', 'ERP', 'MSSQL: Too many deadlocks', 5, 0)] },
  ];
  const d = correlate(P('2', 'erp-app-03', 'ERP', 'HTTP check: response time > 3s', 4, 3), open, T0 + 3 * 60_000);
  expect(d.action).toBe('attach');
  expect(d.action === 'attach' && d.reasons.includes('topology:service')).toBeTruthy();
});

test('unrelated or late problems open a new incident; low severity stays standalone', () => {
  const open = [
    { id: 'INC-1', lastActivityAt: at(0), problems: [P('1', 'erp-db-01', 'ERP', 'MSSQL deadlocks', 5, 0)] },
  ];
  expect(correlate(P('3', 'mes-app-01', 'MES', 'Memory usage > 95%', 3, 2), open, T0 + 2 * 60_000).action).toBe(
    'create',
  );
  expect(correlate(P('4', 'erp-db-01', 'ERP', 'Disk low', 4, 45), open, T0 + 45 * 60_000).action).toBe('create');
  expect(correlate(P('5', 'mes-app-01', 'MES', 'Cert expires', 1, 2), [], T0).action).toBe('standalone');
});

test('RCA ranks the host that alerted first and hardest', () => {
  const ps = [
    P('1', 'erp-db-01', 'ERP', 'MSSQL: Too many deadlocks', 5, 0),
    P('2', 'erp-db-01', 'ERP', 'High CPU utilisation', 4, 1),
    P('3', 'erp-app-03', 'ERP', 'HTTP check: response time > 3s', 4, 4),
  ];
  const r = analyzeRootCause('INC-1', ps, new Date(T0));
  expect(r.candidates[0].entity).toBe('erp-db-01 (ERP)');
  expect(r.candidates[0].confidence > r.candidates[1].confidence).toBeTruthy();
  expect(r.candidates[0].suggestedActions[0]).toMatch(/blocking sessions/);
  const sum = r.candidates.reduce((s, c) => s + c.confidence, 0);
  expect(Math.abs(sum - 1) < 0.02).toBeTruthy();
  expect(incidentSummary(ps)).toMatch(/3 Zabbix problems across 2 hosts/);
});

test('graph has service, host and problem nodes with temporal links', () => {
  const g = buildCorrelationGraph('INC-1', [
    P('1', 'a', 'ERP', 'deadlocks', 5, 0),
    P('2', 'b', 'ERP', 'slow http', 4, 2),
  ]);
  expect(g.nodes.filter((n) => n.kind === 'service').length).toBe(1);
  expect(g.nodes.filter((n) => n.kind === 'host').length).toBe(2);
  expect(g.edges.some((e) => e.reason === 'temporal')).toBeTruthy();
});

test('availability merges overlapping outages per host', () => {
  const from = T0,
    to = T0 + 100 * 60_000;
  const r = availability(
    [
      { hostId: 'a', start: from, end: from + 10 * 60_000 },
      { hostId: 'a', start: from + 5 * 60_000, end: from + 20 * 60_000 }, // overlaps → 20 min total
    ],
    2,
    from,
    to,
    4,
  );
  expect(r.availabilityPct).toBe(90); // 20 min down of 2 hosts × 100 min
  expect(r.availabilityTrend.length).toBe(4);
  expect(r.availabilityTrend[0][1]).toBe(60); // first 25 min: 20 down / 50
});

test('anomaly detection: quiet during warm-up, opens on a spike, closes when back to normal', () => {
  let b: Baseline | undefined;
  const feed = (x: number) => {
    const o = observe(b, x);
    b = o.baseline;
    return o;
  };
  // Normal noise around 40 – nothing raised, even past warm-up.
  for (let i = 0; i < 30; i++) expect(feed(40 + (i % 3) - 1).event).toBe(null);
  const spike = feed(80);
  expect(spike.event).toBe('open');
  expect(spike.z).toBeGreaterThan(ANOMALY.averageZ);
  expect(feed(82).event).toBe(null); // still open, baseline frozen
  expect(b!.mean).toBeLessThan(42);
  expect(feed(40).event).toBe('close');
});

test('anomaly detection: a lasting level shift is accepted as the new normal', () => {
  let b: Baseline | undefined;
  for (let i = 0; i < 20; i++) b = observe(b, 40 + (i % 2)).baseline;
  b = observe(b, 90).baseline;
  let closed = false;
  for (let i = 0; i < ANOMALY.maxOpenSamples && !closed; i++) {
    const o = observe(b, 90);
    b = o.baseline;
    closed = o.event === 'close';
  }
  expect(closed).toBe(true);
  expect(b!.mean).toBe(90);
});
