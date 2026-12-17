import { sanitizeSearch } from '@zabbix-cnh/contracts';
import { queryOf } from '@/core/http/request';
import { json } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { listHosts } from '@/modules/monitoring/hosts.service';

export const dynamic = 'force-dynamic';

/** GET /api/monitoring/hosts?search&group */
export const GET = tenantRoute('monitoring:read', async ({ req, t }) => {
  const q = queryOf(req);
  return json(
    await listHosts(t.tenantId, { search: sanitizeSearch(q.get('search')), group: q.get('group') ?? undefined }),
  );
});
