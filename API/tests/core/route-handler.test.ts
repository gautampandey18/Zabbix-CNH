import { authedRoute, tenantRoute } from '@/core/http/route-handler';

jest.mock('@zabbix-cnh/server-common', () => {
  class HttpError extends Error {
    constructor(
      public status: number,
      message: string,
      public fieldErrors?: Record<string, string>,
    ) {
      super(message);
    }
  }
  return {
    HttpError,
    bearerFrom: (h: string | null) => h?.replace(/^Bearer\s+/i, '') ?? null,
    createLogger: () => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
    verifyAccessToken: jest.fn(async (token: string | null) => {
      if (token !== 'good') throw new HttpError(401, 'Invalid or expired token');
      return { id: 'u1', name: 'User One', email: 'u1@example.com', exp: 0 };
    }),
    requireTenant: jest.fn(async (_user: unknown, tenantId: string | null) => {
      if (tenantId !== 't1') throw new HttpError(403, 'You are not a member of this tenant.');
      return { tenantId, roles: ['viewer'], can: () => true };
    }),
  };
});

const req = (headers: Record<string, string> = {}) => new Request('http://localhost/api/x', { headers });
const seg = { params: Promise.resolve({}) };

describe('route handlers', () => {
  it('returns 401 JSON with a correlation id when the token is invalid', async () => {
    const res = await authedRoute(async () => new Response('ok'))(req({ authorization: 'Bearer bad' }), seg);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ message: 'Invalid or expired token' });
    expect(res.headers.get('x-correlation-id')).toBeTruthy();
  });

  it('returns 403 when the user is not in the tenant', async () => {
    const handler = tenantRoute('monitoring:read', async () => new Response('ok'));
    const res = await handler(req({ authorization: 'Bearer good', 'x-tenant-id': 'other' }), seg);
    expect(res.status).toBe(403);
  });

  it('passes user and tenant context to the handler', async () => {
    const handler = tenantRoute('monitoring:read', async ({ user, t }) =>
      Response.json({ user: user.id, tenant: t.tenantId }),
    );
    const res = await handler(req({ authorization: 'Bearer good', 'x-tenant-id': 't1' }), seg);
    expect(await res.json()).toEqual({ user: 'u1', tenant: 't1' });
  });

  it('hides unexpected errors behind a generic 500', async () => {
    const res = await authedRoute(async () => {
      throw new Error('db exploded');
    })(req({ authorization: 'Bearer good' }), seg);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ message: 'Something went wrong.' });
  });
});
