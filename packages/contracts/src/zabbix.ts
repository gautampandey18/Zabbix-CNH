/**
 * Shape of an event as streamed by Zabbix (Administration › General › Connectors,
 * data type "Events") and forwarded to Kafka by the Zabbix Kafka connector.
 * One JSON object per message. Verify field names against your Zabbix version
 * (docs: manual/config/export/streaming) before go-live.
 */
export interface ZabbixStreamEvent {
  clock: number; // unix seconds
  ns: number;
  /** 1 = problem, 0 = recovery */
  value: 0 | 1;
  eventid: number;
  /** For recovery events: id of the problem event being closed. */
  p_eventid?: number;
  name: string;
  severity: number;
  hosts: Array<{ host: string; name: string }>;
  groups: string[];
  tags: Array<{ tag: string; value: string }>;
}

/**
 * Item value as streamed by Zabbix (connector data type "Item values") to zabbix.metrics.raw.
 * Verify field names against your Zabbix version (manual/config/export/streaming) before go-live.
 */
export interface ZabbixStreamItemValue {
  host: { host: string; name: string };
  groups: string[];
  item_tags?: Array<{ tag: string; value: string }>;
  itemid: number;
  /** Item name, e.g. "CPU utilization". */
  name: string;
  clock: number;
  ns: number;
  value: number | string;
  /** Zabbix value type: 0 float, 3 unsigned (numeric) – others are text and are ignored. */
  type: number;
}

export function isZabbixStreamItemValue(x: unknown): x is ZabbixStreamItemValue {
  const v = x as ZabbixStreamItemValue;
  return !!v && typeof v.itemid === 'number' && typeof v.host?.host === 'string' && Array.isArray(v.groups);
}

export function isZabbixStreamEvent(x: unknown): x is ZabbixStreamEvent {
  const e = x as ZabbixStreamEvent;
  return !!e && typeof e.eventid === 'number' && (e.value === 0 || e.value === 1) && Array.isArray(e.hosts);
}
