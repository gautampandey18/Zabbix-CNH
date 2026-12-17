import { readJson } from '@/core/http/request';
import { noContent } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { acknowledgeProblem } from '@/modules/problems/problems.service';

export const dynamic = 'force-dynamic';

/** POST /api/monitoring/problems/:id/ack  { message, close? } */
export const POST = tenantRoute<{ id: string }>('problems:ack', async ({ req, params, t }) => {
  await acknowledgeProblem(t, params.id, await readJson(req));
  return noContent();
});
