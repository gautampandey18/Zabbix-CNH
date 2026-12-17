import { HttpError } from '@zabbix-cnh/server-common';
import { HTTP_STATUS, PLATFORM_MESSAGES } from '@/constants';
import { readJson } from '@/core/http/request';
import { json } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { isIntegrationTarget, testConnection } from '@/modules/platform/integrations.service';

export const dynamic = 'force-dynamic';

/** POST /api/platform/integrations/test  { target: "zabbix" | "kafka" | "realtime" } */
export const POST = tenantRoute('monitoring:read', async ({ req, t }) => {
  const { target } = await readJson<{ target?: unknown }>(req);
  if (!isIntegrationTarget(target)) throw new HttpError(HTTP_STATUS.BAD_REQUEST, PLATFORM_MESSAGES.UNKNOWN_TARGET);
  return json(await testConnection(t, target));
});
