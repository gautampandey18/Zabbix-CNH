import { json } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { integrationsStatus } from '@/modules/platform/integrations.service';

export const dynamic = 'force-dynamic';

/** GET /api/platform/integrations – Zabbix API, Kafka topics / consumer lag and WebSocket gateway health. */
export const GET = tenantRoute('monitoring:read', async ({ t }) => json(await integrationsStatus(t)));
