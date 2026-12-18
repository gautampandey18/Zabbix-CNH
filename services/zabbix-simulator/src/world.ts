import type { ZabbixStreamEvent, ZabbixStreamItemValue } from '@zabbix-cnh/contracts';

/* In-memory fake Zabbix: host groups, hosts, items, problems. Deterministic-ish for demos. */

export interface SimHost {
  hostid: string;
  host: string; // technical name
  name: string;
  group: string; // host group name
  ip: string;
  service: string;
  available: 1 | 2; // 1 = available, 2 = unavailable (Zabbix interface availability)
  maintenance: boolean;
  cpu: number;
  mem: number;
  /** Temporary unusual jump on one metric (anomaly-detection demo), cleared after `ticks` ticks. */
  spike?: { metric: 'cpu' | 'mem'; delta: number; ticks: number };
}

export interface SimProblem {
  eventid: number;
  hostid: string;
  name: string;
  severity: number;
  clock: number;
  acknowledged: boolean;
  tags: Array<{ tag: string; value: string }>;
}

export interface HostGroupDef {
  group: string;
  tenantId: string;
  service: string;
  hostPrefixes: string[];
}
export interface ProblemTemplate {
  name: string;
  severity: number;
  cascade?: string[];
}

/** Event ids are unique across restarts (like real Zabbix eventids) – the local database keeps old problems. */
let seq = Math.floor(Date.now() / 1000) * 100;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

export class World {
  hosts: SimHost[] = [];
  groups: Array<{ groupid: string; name: string }>;
  problems = new Map<number, SimProblem>();

  /** Host groups and problem templates come from mock-data/zabbix/*.json. */
  constructor(
    groupDefs: HostGroupDef[],
    private templates: ProblemTemplate[],
  ) {
    this.groups = groupDefs.map((g, i) => ({ groupid: String(100 + i), name: g.group }));
    let n = 1;
    groupDefs.forEach(({ group, service, hostPrefixes }, gi) => {
      hostPrefixes.forEach((prefix) => {
        for (let i = 1; i <= 3; i++) {
          const host = `${prefix}-${String(i).padStart(2, '0')}`;
          this.hosts.push({
            hostid: String(10000 + n),
            host,
            name: host,
            group,
            service,
            ip: `10.${20 + Math.floor(gi / 4)}.${gi}.${10 + n}`,
            available: 1,
            maintenance: n % 19 === 0,
            cpu: rnd(10, 70),
            mem: rnd(30, 75),
          });
          n++;
        }
      });
    });
  }

  groupOf(hostid: string) {
    return this.hosts.find((h) => h.hostid === hostid)?.group ?? '';
  }

  /** Create a problem event (and optionally schedule cascades by returning them). */
  raise(
    host?: SimHost,
    tpl: ProblemTemplate = pick(this.templates),
  ): { event: ZabbixStreamEvent; cascades: Array<{ host: SimHost; name: string; severity: number }> } {
    const h = host ?? pick(this.hosts.filter((x) => !x.maintenance));
    const p: SimProblem = {
      eventid: ++seq,
      hostid: h.hostid,
      name: tpl.name,
      severity: tpl.severity,
      clock: Math.floor(Date.now() / 1000),
      acknowledged: false,
      tags: [
        { tag: 'service', value: h.service },
        { tag: 'scope', value: tpl.name.includes('agent') ? 'availability' : 'performance' },
      ],
    };
    this.problems.set(p.eventid, p);
    if (tpl.name.includes('agent is not available')) h.available = 2;
    if (tpl.name.includes('CPU')) h.cpu = rnd(91, 99);
    if (tpl.name.includes('Memory')) h.mem = rnd(95, 99);
    const siblings = this.hosts.filter(
      (x) => x.service === h.service && x.group.split('/')[0] === h.group.split('/')[0] && x.hostid !== h.hostid,
    );
    const cascades = (tpl.cascade ?? []).map((name, i) => ({
      host: i === 0 ? h : pick(siblings.length ? siblings : [h]),
      name,
      severity: Math.max(2, tpl.severity - 1),
    }));
    return { event: this.toEvent(p, 1), cascades };
  }

  resolveRandom(): ZabbixStreamEvent | null {
    const open = [...this.problems.values()];
    if (open.length < 4) return null;
    const p = open[0]; // oldest first
    return this.resolve(p.eventid);
  }

  resolve(eventid: number): ZabbixStreamEvent | null {
    const p = this.problems.get(eventid);
    if (!p) return null;
    this.problems.delete(eventid);
    const h = this.hosts.find((x) => x.hostid === p.hostid);
    if (h && ![...this.problems.values()].some((q) => q.hostid === h.hostid && q.name.includes('agent')))
      h.available = 1;
    const rec = { ...p, eventid: ++seq, clock: Math.floor(Date.now() / 1000) };
    return { ...this.toEvent(rec, 0), p_eventid: p.eventid };
  }

  private toEvent(p: SimProblem, value: 0 | 1): ZabbixStreamEvent {
    const h = this.hosts.find((x) => x.hostid === p.hostid)!;
    return {
      clock: p.clock,
      ns: 0,
      value,
      eventid: p.eventid,
      name: p.name,
      severity: p.severity,
      hosts: [{ host: h.host, name: h.name }],
      groups: [h.group],
      tags: p.tags,
    };
  }

  /** Slowly drift metrics so charts look alive. */
  tick() {
    this.hosts.forEach((h) => {
      h.cpu = Math.min(99, Math.max(2, h.cpu + rnd(-4, 4)));
      h.mem = Math.min(99, Math.max(10, h.mem + rnd(-2, 2)));
      if (h.spike && --h.spike.ticks <= 0) h.spike = undefined;
    });
  }

  /** Unusual jump on one host that no Zabbix trigger fires for – only anomaly detection can catch it. */
  injectAnomaly(host?: SimHost, ticks = 6): SimHost {
    const h = host ?? pick(this.hosts.filter((x) => !x.maintenance));
    h.spike = { metric: Math.random() < 0.5 ? 'cpu' : 'mem', delta: rnd(25, 40), ticks };
    return h;
  }

  /** Current CPU / memory of every host, in connector "item values" format (item ids match item.get). */
  itemValues(): ZabbixStreamItemValue[] {
    const clock = Math.floor(Date.now() / 1000);
    return this.hosts.flatMap((h) =>
      (
        [
          ['1', 'CPU utilization', h.cpu, 'cpu'],
          ['2', 'Memory utilization', h.mem, 'mem'],
        ] as const
      ).map(([suffix, name, base, metric]) => ({
        host: { host: h.host, name: h.name },
        groups: [h.group],
        item_tags: [{ tag: 'service', value: h.service }],
        itemid: Number(`${h.hostid}${suffix}`),
        name,
        clock,
        ns: 0,
        value: Number(Math.min(100, base + (h.spike?.metric === metric ? h.spike.delta : 0)).toFixed(2)),
        type: 0,
      })),
    );
  }
}
