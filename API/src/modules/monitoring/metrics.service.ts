import type { MetricSeries } from '@zabbix-cnh/contracts';
import { TRENDS_FROM_RANGE, ZABBIX_ITEM_KEYS } from '@/constants';
import { parseRange } from '@/core/time/range';
import { zabbixCall } from '@/core/zabbix/zabbix.client';
import type { ZabbixHistoryPoint, ZabbixItem, ZabbixTrendPoint } from '@/core/zabbix/zabbix.types';
import { getHost } from './hosts.service';

const toIso = (clock: string) => new Date(Number(clock) * 1000).toISOString();

/** CPU, memory and traffic series for a host: history.get for short ranges, trend.get for 7 days. */
export async function hostMetrics(tenantId: string, hostName: string, fromIso: string | null): Promise<MetricSeries[]> {
  const { zabbixHost } = await getHost(tenantId, hostName);
  const { from, to, range } = parseRange(fromIso);
  const items = await zabbixCall<ZabbixItem[]>('item.get', {
    hostids: [zabbixHost.hostid],
    output: ['itemid', 'key_', 'name', 'units', 'value_type'],
    filter: { key_: Object.values(ZABBIX_ITEM_KEYS) },
  });
  const useTrends = range === TRENDS_FROM_RANGE;

  return Promise.all(
    items.map(async (item): Promise<MetricSeries> => {
      const params = {
        itemids: [item.itemid],
        time_from: Math.floor(from / 1000),
        time_till: Math.floor(to / 1000),
        sortfield: 'clock',
        sortorder: 'ASC',
      };
      const points: Array<[string, number]> = useTrends
        ? (await zabbixCall<ZabbixTrendPoint[]>('trend.get', { ...params, output: ['clock', 'value_avg'] })).map(
            (p) => [toIso(p.clock), Number(p.value_avg)],
          )
        : (
            await zabbixCall<ZabbixHistoryPoint[]>('history.get', {
              ...params,
              history: Number(item.value_type),
              output: 'extend',
            })
          ).map((p) => [toIso(p.clock), Number(p.value)]);
      return { itemKey: item.key_, label: item.name, unit: item.units === 'bps' ? ' bps' : item.units, points };
    }),
  );
}
