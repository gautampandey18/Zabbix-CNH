import { queryOf } from '@/core/http/request';
import { json } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { getSummary } from '@/modules/monitoring/summary.service';

export const dynamic = 'force-dynamic';

/** GET /api/monitoring/summary?from=ISO */
export const GET = tenantRoute('monitoring:read', async ({ req, t }) =>
  json(await getSummary(t.tenantId, queryOf(req).get('from'))),
);
