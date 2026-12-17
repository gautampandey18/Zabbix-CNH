import { json } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { getRootCause } from '@/modules/rca/rca.service';

export const dynamic = 'force-dynamic';

/** GET /api/aiops/incidents/:id/root-cause */
export const GET = tenantRoute<{ id: string }>('rca:read', async ({ params, t }) =>
  json(await getRootCause(t, params.id)),
);
