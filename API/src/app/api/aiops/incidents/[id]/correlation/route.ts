import { json } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { getCorrelationGraph } from '@/modules/rca/rca.service';

export const dynamic = 'force-dynamic';

/** GET /api/aiops/incidents/:id/correlation */
export const GET = tenantRoute<{ id: string }>('correlation:read', async ({ params, t }) =>
  json(await getCorrelationGraph(t, params.id)),
);
