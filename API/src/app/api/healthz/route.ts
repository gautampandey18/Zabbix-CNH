import { HTTP_STATUS } from '@/constants';
import { json } from '@/core/http/response';
import { checkHealth } from '@/modules/health/health.service';

export const dynamic = 'force-dynamic';

/** GET /api/healthz – Postgres + Zabbix dependency check (no auth; keep internal). */
export async function GET(): Promise<Response> {
  const report = await checkHealth();
  return json(report, report.ok ? HTTP_STATUS.OK : HTTP_STATUS.SERVICE_UNAVAILABLE);
}
