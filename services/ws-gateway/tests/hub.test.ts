import type { Problem, RealtimeTopic, Role, ServerFrame } from '@zabbix-cnh/contracts';
import { Hub, type HubSession } from '../src/hub.js';

const problem = (id: string) => ({ id }) as unknown as Problem;
function session(tenantId: string, roles: Role[], topics: RealtimeTopic[]): HubSession & { got: ServerFrame[] } {
  const got: ServerFrame[] = [];
  return { id: Math.random().toString(), tenantId, roles, topics: new Set(topics), send: (f) => got.push(f), got };
}

test('delivers only to same tenant, subscribed topic and permitted role', () => {
  const hub = new Hub(10, 'e1');
  const a = session('t1', ['viewer'], ['problems', 'rca']);
  const b = session('t2', ['engineer'], ['problems']);
  const c = session('t1', ['engineer'], ['rca']);
  [a, b, c].forEach((s) => hub.add(s));
  hub.publish({ type: 'problem.created', tenantId: 't1', payload: problem('1') });
  hub.publish({
    type: 'rca.updated',
    tenantId: 't1',
    payload: { incidentId: 'i', generatedAt: '', modelVersion: '', candidates: [] },
  });
  expect(a.got.length).toBe(1); // viewer: rca filtered out by permission
  expect(b.got.length).toBe(0); // other tenant
  expect(c.got.length).toBe(1); // engineer gets rca
  expect((a.got[0] as { seq: number }).seq).toBe(1);
});

test('resume replays the gap, or asks for resync when it cannot', () => {
  const hub = new Hub(3, 'e1');
  for (let i = 1; i <= 5; i++) hub.publish({ type: 'problem.created', tenantId: 't1', payload: problem(String(i)) });
  const s = session('t1', ['viewer'], ['problems']);
  expect(hub.resume(s, 3, 'e1')).toBe(true);
  expect(s.got.map((f) => (f as { seq: number }).seq)).toEqual([4, 5]);
  const s2 = session('t1', ['viewer'], ['problems']);
  expect(hub.resume(s2, 0, 'e1')).toBe(false); // buffer only holds 3..5
  expect(s2.got[0].type).toBe('resync');
  const s3 = session('t1', ['viewer'], ['problems']);
  expect(hub.resume(s3, 4, 'other-instance')).toBe(false);
});
