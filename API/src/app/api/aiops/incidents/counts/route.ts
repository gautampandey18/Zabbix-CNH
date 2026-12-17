import { incidentStatusCounts } from '@zabbix-cnh/server-common';
import type { IncidentCounts } from '@zabbix-cnh/contracts';
import { json } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';

export const dynamic = 'force-dynamic';

/** GET /api/aiops/incidents/counts – number of incidents per status (+ active = not resolved). */
export const GET = tenantRoute('incidents:read', async ({ t }) => {
  const c = await incidentStatusCounts(t.tenantId);
  const body: IncidentCounts = { ...c, active: c.open + c.investigating + c.mitigated };
  return json(body);
});
