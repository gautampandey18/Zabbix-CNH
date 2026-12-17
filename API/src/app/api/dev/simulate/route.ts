import { readJson } from '@/core/http/request';
import { json } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { runDevAction } from '@/modules/dev/dev.service';

export const dynamic = 'force-dynamic';

/** POST /api/dev/simulate  { action: "raise-problem" | "drop-realtime", severity? } – local runtime only (404 elsewhere). */
export const POST = tenantRoute('monitoring:read', async ({ req, t }) =>
  json(await runDevAction(t, await readJson(req))),
);
