import { SEVERITY_MAX, SEVERITY_MIN } from '@/constants';
import { intParam, queryOf } from '@/core/http/request';
import { json } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { findIncidents } from '@/modules/incidents/incidents.service';

export const dynamic = 'force-dynamic';

/** GET /api/aiops/incidents?status=active|open|investigating|mitigated|resolved&minSeverity */
export const GET = tenantRoute('incidents:read', async ({ req, t }) => {
  const q = queryOf(req);
  return json(
    await findIncidents(t.tenantId, q.get('status'), intParam(q.get('minSeverity'), SEVERITY_MIN, SEVERITY_MAX)),
  );
});
