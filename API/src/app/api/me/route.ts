import { authedRoute } from '@/core/http/route-handler';
import { json } from '@/core/http/response';
import { getCurrentUser } from '@/modules/session/session.service';

export const dynamic = 'force-dynamic';

/** GET /api/me – current user, tenants and roles per tenant. */
export const GET = authedRoute(async ({ user }) => json(await getCurrentUser(user)));
