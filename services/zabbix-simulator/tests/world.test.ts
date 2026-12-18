import { readFileSync } from 'node:fs';
import path from 'node:path';
import { World, type HostGroupDef, type ProblemTemplate } from '../src/world';

const data = (f: string) => JSON.parse(readFileSync(path.join(__dirname, '../../../mock-data/zabbix', f), 'utf8'));
const world = () =>
  new World(data('host-groups.json') as HostGroupDef[], data('problem-templates.json') as ProblemTemplate[]);

describe('Zabbix simulator world', () => {
  it('builds hosts from mock-data host groups', () => {
    const w = world();
    expect(w.hosts.length).toBeGreaterThan(20);
    expect(new Set(w.hosts.map((h) => h.group)).size).toBe(w.groups.length);
  });

  it('gives event ids that never repeat across restarts (the local database keeps old problems)', () => {
    const a = world().raise().event.eventid;
    const b = world().raise().event.eventid;
    expect(Number(b)).toBeGreaterThan(Number(a));
    expect(Number(a)).toBeGreaterThan(Math.floor(Date.now() / 1000) * 100 - 1);
  });

  it('raises a connector-format event on the chosen host and recovers it', () => {
    const w = world();
    const host = w.hosts[0];
    const { event } = w.raise(host, { name: 'Developer test: synthetic problem', severity: 4 });
    expect(event).toMatchObject({
      value: 1,
      severity: 4,
      name: 'Developer test: synthetic problem',
      hosts: [{ host: host.host }],
    });
    expect(event.groups).toContain(host.group);
    expect(w.problems.size).toBe(1);
  });

  it('streams item values and shows an injected spike only until it expires', () => {
    const w = world();
    const h = w.injectAnomaly(w.hosts[0], 1);
    const { metric, delta } = h.spike!;
    const itemid = Number(`${h.hostid}${metric === 'cpu' ? 1 : 2}`);
    const values = w.itemValues();
    expect(values).toHaveLength(w.hosts.length * 2);
    expect(values.find((v) => v.itemid === itemid)!.value).toBeCloseTo(
      Math.min(100, (metric === 'cpu' ? h.cpu : h.mem) + delta),
      1,
    );
    w.tick();
    expect(h.spike).toBeUndefined();
  });
});
