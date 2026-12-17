/** Subset of Zabbix API objects used by the API. */
export interface ZabbixGroup {
  groupid: string;
  name: string;
}

export interface ZabbixHost {
  hostid: string;
  host: string;
  name: string;
  maintenance_status: string;
  hostgroups: ZabbixGroup[];
  interfaces: Array<{ ip: string; available: string }>;
}

export interface ZabbixItem {
  itemid: string;
  hostid: string;
  key_: string;
  name: string;
  units: string;
  value_type: string;
  lastvalue: string;
  lastclock: string;
}

export interface ZabbixHistoryPoint {
  clock: string;
  value: string;
}

export interface ZabbixTrendPoint {
  clock: string;
  value_avg: string;
}
