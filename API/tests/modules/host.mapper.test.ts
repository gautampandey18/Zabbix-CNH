import { hostStatus, matchesHostFilter, stripTenantPrefix, toHost } from '@/modules/monitoring/host.mapper';
import type { ZabbixHost, ZabbixItem } from '@/core/zabbix/zabbix.types';

const zHost = (over: Partial<ZabbixHost> = {}): ZabbixHost => ({
  hostid: '10001',
  host: 'erp-db-01',
  name: 'ERP DB 01',
  maintenance_status: '0',
  hostgroups: [
    { groupid: '1', name: 'Templates' },
    { groupid: '100', name: 'AGRI/ERP' },
  ],
  interfaces: [{ ip: '10.20.0.11', available: '1' }],
  ...over,
});

describe('host mapper', () => {
  it('derives status from maintenance and interface availability', () => {
    expect(hostStatus(zHost())).toBe('up');
    expect(hostStatus(zHost({ interfaces: [{ ip: '', available: '2' }] }))).toBe('down');
    expect(hostStatus(zHost({ maintenance_status: '1', interfaces: [{ ip: '', available: '2' }] }))).toBe(
      'maintenance',
    );
    expect(hostStatus(zHost({ interfaces: [{ ip: '', available: '0' }] }))).toBe('unknown');
  });

  it('strips the tenant prefix from host groups', () => {
    expect(stripTenantPrefix('AGRI/ERP')).toBe('ERP');
    expect(stripTenantPrefix('Linux servers')).toBe('Linux servers');
  });

  it('maps a Zabbix host with items to a portal host using the tenant group', () => {
    const items: ZabbixItem[] = [
      {
        itemid: '1',
        hostid: '10001',
        key_: 'system.cpu.util',
        name: 'CPU',
        units: '%',
        value_type: '0',
        lastvalue: '93.27',
        lastclock: '1765346400',
      },
      {
        itemid: '2',
        hostid: '10001',
        key_: 'vm.memory.utilization',
        name: 'Mem',
        units: '%',
        value_type: '0',
        lastvalue: '41',
        lastclock: '1765346300',
      },
      {
        itemid: '3',
        hostid: '99999',
        key_: 'system.cpu.util',
        name: 'CPU',
        units: '%',
        value_type: '0',
        lastvalue: '5',
        lastclock: '1',
      },
    ];
    const h = toHost(zHost(), items, ['AGRI/ERP'], 3);
    expect(h).toMatchObject({
      id: 'erp-db-01',
      group: 'ERP',
      status: 'up',
      cpuPct: 93.3,
      memPct: 41,
      activeProblems: 3,
    });
    expect(h.lastSeen).toBe(new Date(1765346400 * 1000).toISOString());
  });

  it('filters by search text and group', () => {
    const h = toHost(zHost(), [], ['AGRI/ERP'], 0);
    expect(matchesHostFilter(h, '10.20')).toBe(true);
    expect(matchesHostFilter(h, 'mes')).toBe(false);
    expect(matchesHostFilter(h, undefined, 'MES')).toBe(false);
  });
});
