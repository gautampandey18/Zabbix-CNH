import { queryOf } from '@/core/http/request';
import { json } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { searchTenant } from '@/modules/search/search.service';

export const dynamic = 'force-dynamic';

/** GET /api/search?q=  – hosts, active problems and incidents of the active tenant (5 each). */
export const GET = tenantRoute('monitoring:read', async ({ req, t }) =>
  json(await searchTenant(t, queryOf(req).get('q'))),
);
