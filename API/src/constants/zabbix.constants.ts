/** Zabbix item keys the portal charts and lists. */
export const ZABBIX_ITEM_KEYS = {
  CPU: 'system.cpu.util',
  MEMORY: 'vm.memory.utilization',
  NET_IN: 'net.if.in["eth0"]',
} as const;

/** event.acknowledge `action` bit-mask values (Zabbix 7.x). */
export const ZABBIX_ACK_ACTION = {
  CLOSE: 1,
  ACKNOWLEDGE: 2,
  ADD_MESSAGE: 4,
} as const;

/** Host interface availability values returned by host.get. */
export const ZABBIX_AVAILABILITY = { AVAILABLE: '1', UNAVAILABLE: '2' } as const;
export const ZABBIX_MAINTENANCE_ON = '1';

export const ZABBIX_CACHE = {
  /** host-group name → id cache. */
  GROUP_IDS_TTL_MS: 5 * 60_000,
} as const;

export const ZABBIX_JSONRPC = { VERSION: '2.0', CONTENT_TYPE: 'application/json-rpc' } as const;
