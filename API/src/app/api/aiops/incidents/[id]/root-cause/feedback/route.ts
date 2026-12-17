import { readJson } from '@/core/http/request';
import { noContent } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { recordRcaFeedback, type RcaFeedbackBody } from '@/modules/rca/rca.service';

export const dynamic = 'force-dynamic';

/** POST /api/aiops/incidents/:id/root-cause/feedback  { candidateId, verdict, reason?, details? } */
export const POST = tenantRoute<{ id: string }>('rca:feedback', async ({ req, params, t }) => {
  await recordRcaFeedback(t, params.id, await readJson<RcaFeedbackBody>(req));
  return noContent();
});
