import { randomUUID } from 'node:crypto';
import {
  HttpError,
  bearerFrom,
  createLogger,
  requireTenant,
  verifyAccessToken,
  type Principal,
  type TenantContext,
} from '@zabbix-cnh/server-common';
import type { Permission } from '@zabbix-cnh/contracts';
import { APP, HEADERS, HTTP_STATUS, MESSAGES } from '@/constants';
import { json } from './response';

export const logger = createLogger(APP.NAME);

interface BaseContext<P> {
  req: Request;
  params: P;
  correlationId: string;
}
export type AuthedContext<P> = BaseContext<P> & { user: Principal };
export type TenantRouteContext<P> = AuthedContext<P> & { t: TenantContext };

type Segment<P> = { params: Promise<P> };

function toErrorResponse(err: unknown, correlationId: string): Response {
  const headers = { [HEADERS.CORRELATION_ID]: correlationId };
  if (err instanceof HttpError) {
    return json({ message: err.message, fieldErrors: err.fieldErrors }, err.status, headers);
  }
  logger.error('unhandled error', { correlationId, err });
  return json({ message: MESSAGES.INTERNAL }, HTTP_STATUS.INTERNAL_ERROR, headers);
}

/** Authenticated route (no tenant needed, e.g. /api/me). */
export function authedRoute<P = Record<string, never>>(handler: (c: AuthedContext<P>) => Promise<Response>) {
  return async (req: Request, segment: Segment<P>): Promise<Response> => {
    const correlationId = req.headers.get(HEADERS.CORRELATION_ID) ?? randomUUID();
    try {
      const user = await verifyAccessToken(bearerFrom(req.headers.get(HEADERS.AUTHORIZATION)));
      return await handler({ req, params: await segment.params, correlationId, user });
    } catch (err) {
      return toErrorResponse(err, correlationId);
    }
  };
}

/** Authenticated + tenant-scoped + permission-checked route. */
export function tenantRoute<P = Record<string, never>>(
  permission: Permission,
  handler: (c: TenantRouteContext<P>) => Promise<Response>,
) {
  return authedRoute<P>(async (c) => {
    const t = await requireTenant(c.user, c.req.headers.get(HEADERS.TENANT), permission);
    return handler({ ...c, t });
  });
}
