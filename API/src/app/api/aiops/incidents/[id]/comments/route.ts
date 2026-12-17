import { readJson } from '@/core/http/request';
import { created } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { addComment } from '@/modules/incidents/incidents.service';

export const dynamic = 'force-dynamic';

/** POST /api/aiops/incidents/:id/comments  { text } */
export const POST = tenantRoute<{ id: string }>('incidents:update', async ({ req, params, t }) => {
  await addComment(t, params.id, await readJson(req));
  return created();
});
