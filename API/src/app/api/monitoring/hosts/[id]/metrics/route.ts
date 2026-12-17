import { queryOf } from '@/core/http/request';
import { json } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { hostMetrics } from '@/modules/monitoring/metrics.service';

export const dynamic = 'force-dynamic';

/** GET /api/monitoring/hosts/:host/metrics?from=ISO */
export const GET = tenantRoute<{ id: string }>('monitoring:read', async ({ req, params, t }) =>
  json(await hostMetrics(t.tenantId, decodeURIComponent(params.id), queryOf(req).get('from'))),
);
