import { json } from '@/core/http/response';
import { tenantRoute } from '@/core/http/route-handler';
import { recentNotifications } from '@/modules/notifications/notifications.service';

export const dynamic = 'force-dynamic';

/** GET /api/notifications – last 24 h of problems (Average+), incidents and root-cause results, newest first. */
export const GET = tenantRoute('monitoring:read', async ({ t }) => json(await recentNotifications(t)));
