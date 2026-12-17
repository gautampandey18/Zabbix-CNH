import { SEVERITY_MAX, SEVERITY_MIN } from '@/constants';
import { intParam, queryOf } from '@/core/http/request';
import { json } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { listProblems } from '@/modules/problems/problems.service';

export const dynamic = 'force-dynamic';

/** GET /api/monitoring/problems?minSeverity&hostId&unacknowledged=true */
export const GET = tenantRoute('monitoring:read', async ({ req, t }) => {
  const q = queryOf(req);
  return json(
    await listProblems(t.tenantId, {
      minSeverity: intParam(q.get('minSeverity'), SEVERITY_MIN, SEVERITY_MAX),
      hostId: q.get('hostId') ?? undefined,
      unacknowledged: q.get('unacknowledged') === 'true',
    }),
  );
});
