import { db } from '@zabbix-cnh/server-common';
import { zabbixCall } from '@/core/zabbix/zabbix.client';

export interface HealthReport {
  ok: boolean;
  checks: Record<string, string>;
}

/** Dependency check for probes – expose only inside the VNet. */
export async function checkHealth(): Promise<HealthReport> {
  const checks: Record<string, string> = {};
  try {
    await db().query('SELECT 1');
    checks.postgres = 'ok';
  } catch {
    checks.postgres = 'down';
  }
  try {
    checks.zabbix = `ok (${await zabbixCall<string>('apiinfo.version')})`;
  } catch {
    checks.zabbix = 'down';
  }
  return { ok: Object.values(checks).every((v) => v.startsWith('ok')), checks };
}
