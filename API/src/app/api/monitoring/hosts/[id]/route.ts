import { json } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { getHost } from '@/modules/monitoring/hosts.service';

export const dynamic = 'force-dynamic';

/** GET /api/monitoring/hosts/:host – :host is the Zabbix technical host name. */
export const GET = tenantRoute<{ id: string }>('monitoring:read', async ({ params, t }) =>
  json((await getHost(t.tenantId, decodeURIComponent(params.id))).host),
);
