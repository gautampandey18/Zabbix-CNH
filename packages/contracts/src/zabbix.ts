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

export function isZabbixStreamEvent(x: unknown): x is ZabbixStreamEvent {
  const e = x as ZabbixStreamEvent;
  return !!e && typeof e.eventid === 'number' && (e.value === 0 || e.value === 1) && Array.isArray(e.hosts);
}
