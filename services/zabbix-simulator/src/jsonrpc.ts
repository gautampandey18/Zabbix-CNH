import { SIMULATOR } from './constants/simulator.constants.js';
import type { World } from './world.js';

/**
 * Subset of the Zabbix 7 JSON-RPC API used by the AIOps API.
 * Parameters/outputs mirror the real API closely enough for development;
 * production talks to the real Zabbix at ZABBIX_API_URL.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- JSON-RPC params are untyped by design
type Params = Record<string, any>;

const ITEMS = [
  { suffix: '1', key_: 'system.cpu.util', name: 'CPU utilization', units: '%' },
  { suffix: '2', key_: 'vm.memory.utilization', name: 'Memory utilization', units: '%' },
  { suffix: '3', key_: 'net.if.in["eth0"]', name: 'Interface eth0: Bits received', units: 'bps' },
];

function series(from: number, till: number, base: number, amp: number, seed: number) {
  const span = till - from;
  const step = Math.max(60, Math.floor(span / 240));
  const out: Array<{ clock: string; value: string }> = [];
  for (let t = from; t <= till; t += step) {
    const v = base + Math.sin((t + seed * 997) / 1800) * amp + Math.sin(t / 311 + seed) * amp * 0.3;
    out.push({ clock: String(t), value: String(Math.max(0, v).toFixed(2)) });
  }
  return out;
}

export function handleRpc(world: World, method: string, params: Params): unknown {
  switch (method) {
    case 'apiinfo.version':
      return SIMULATOR.ZABBIX_VERSION;

    case 'hostgroup.get': {
      const names: string[] | undefined = params.filter?.name;
      return world.groups.filter((g) => !names || names.includes(g.name));
    }

    case 'host.get': {
      const gids: string[] | undefined = params.groupids;
      const hostids: string[] | undefined = params.hostids;
      const techNames: string[] | undefined = params.filter?.host;
      const allowedGroups = gids ? world.groups.filter((g) => gids.includes(g.groupid)).map((g) => g.name) : null;
      return world.hosts
        .filter(
          (h) =>
            (!allowedGroups || allowedGroups.includes(h.group)) &&
            (!hostids || hostids.includes(h.hostid)) &&
            (!techNames || techNames.includes(h.host)),
        )
        .map((h) => ({
          hostid: h.hostid,
          host: h.host,
          name: h.name,
          maintenance_status: h.maintenance ? '1' : '0',
          hostgroups: [{ groupid: world.groups.find((g) => g.name === h.group)!.groupid, name: h.group }],
          interfaces: [{ ip: h.ip, available: String(h.available) }],
        }));
    }

    case 'item.get': {
      const hostids: string[] = params.hostids ?? world.hosts.map((h) => h.hostid);
      return hostids.flatMap((hid) => {
        const h = world.hosts.find((x) => x.hostid === hid);
        if (!h) return [];
        return ITEMS.map((it) => ({
          itemid: `${hid}${it.suffix}`,
          hostid: hid,
          key_: it.key_,
          name: it.name,
          units: it.units,
          value_type: '0',
          lastvalue: String((it.suffix === '1' ? h.cpu : it.suffix === '2' ? h.mem : 1.2e8).toFixed(2)),
          lastclock: String(Math.floor(Date.now() / 1000) - 30),
        }));
      });
    }

    case 'history.get':
    case 'trend.get': {
      const from = Number(params.time_from ?? Math.floor(Date.now() / 1000) - 3600);
      const till = Number(params.time_till ?? Math.floor(Date.now() / 1000));
      const itemids: string[] = params.itemids ?? [];
      return itemids.flatMap((id) => {
        const hostid = id.slice(0, -1);
        const kind = id.slice(-1);
        const h = world.hosts.find((x) => x.hostid === hostid);
        const base = kind === '1' ? (h?.cpu ?? 40) * 0.8 : kind === '2' ? (h?.mem ?? 60) * 0.95 : 1.2e8;
        const amp = kind === '3' ? 4e7 : 12;
        return series(from, till, base, amp, Number(hostid)).map((p) =>
          method === 'trend.get'
            ? { itemid: id, clock: p.clock, value_avg: p.value, value_min: p.value, value_max: p.value }
            : { itemid: id, ...p },
        );
      });
    }

    case 'problem.get': {
      const gids: string[] | undefined = params.groupids;
      const allowed = gids ? world.groups.filter((g) => gids.includes(g.groupid)).map((g) => g.name) : null;
      return [...world.problems.values()]
        .filter((p) => !allowed || allowed.includes(world.groupOf(p.hostid)))
        .map((p) => ({
          eventid: String(p.eventid),
          objectid: p.hostid,
          name: p.name,
          severity: String(p.severity),
          clock: String(p.clock),
          acknowledged: p.acknowledged ? '1' : '0',
          tags: p.tags,
        }));
    }

    case 'event.acknowledge': {
      const ids: Array<string | number> = Array.isArray(params.eventids) ? params.eventids : [params.eventids];
      const action = Number(params.action ?? 0);
      ids.forEach((id) => {
        const p = world.problems.get(Number(id));
        if (p && action & 2) p.acknowledged = true;
      });
      return { eventids: ids.map(Number) };
    }

    default:
      throw Object.assign(new Error(`Method not found: ${method}`), { code: -32601 });
  }
}
