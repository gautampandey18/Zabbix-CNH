import { fetchBaseQuery, type BaseQueryFn, type FetchArgs, type FetchBaseQueryError } from '@reduxjs/toolkit/query';
import { env } from '@/config/env';
import { tokenProvider } from '@/auth/tokenProvider';
import { API_HEADERS, HTTP_STATUS, UI } from '@/constants';
import { failNextRequestSet, sessionExpiredSet } from '@/store/uiSlice';

export const TENANT_HEADER = API_HEADERS.TENANT;
export const CORRELATION_HEADER = API_HEADERS.CORRELATION_ID;

function correlationId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

const rawBaseQuery = fetchBaseQuery({
  baseUrl: env.apiBaseUrl,
  // No request may hang forever (stalled proxy / network): reads time out and are retried once below.
  timeout: UI.REQUEST_TIMEOUT_MS,
  prepareHeaders: async (headers, { getState }) => {
    const token = await tokenProvider.getToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const tenantId = (getState() as { tenant: { activeTenantId: string | null } }).tenant.activeTenantId;
    if (tenantId) headers.set(TENANT_HEADER, tenantId);
    headers.set(CORRELATION_HEADER, correlationId());
    headers.set('Accept', 'application/json');
    return headers;
  },
});

/**
 * Wraps fetchBaseQuery:
 *  - 401 → show the session-expired dialog (the page and anything typed stay as they are)
 *  - developer tools: "Make next API call fail" returns one simulated 503
 */
export const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (args, api, extra) => {
  const ui = (api.getState() as { ui?: { failNextRequest?: boolean } }).ui;
  if (ui?.failNextRequest) {
    api.dispatch(failNextRequestSet(false));
    return {
      error: {
        status: HTTP_STATUS.SERVICE_UNAVAILABLE,
        data: { message: 'Simulated failure (developer tools). Try again.' },
      },
    };
  }
  let result = await rawBaseQuery(args, api, extra);
  const isRead = typeof args === 'string' || !args.method || args.method.toUpperCase() === 'GET';
  if (isRead && (result.error?.status === 'TIMEOUT_ERROR' || result.error?.status === 'FETCH_ERROR')) {
    result = await rawBaseQuery(args, api, extra); // one retry for idempotent reads
  }
  if (result.error?.status === HTTP_STATUS.UNAUTHORIZED) {
    api.dispatch(sessionExpiredSet(true));
    tokenProvider.notifyUnauthorized();
  }
  return result;
};

export function errorMessage(err: unknown): string {
  if (!err) return 'Unknown error';
  const e = err as FetchBaseQueryError & { message?: string };
  if (typeof e.status === 'number') {
    if (e.status === 403) return 'You do not have permission for this action in the selected tenant.';
    if (e.status === 404) return 'Not found.';
    if (e.status === 401) return 'Your session has expired. Sign in again.';
    const data = e.data as { message?: string } | undefined;
    return data?.message ?? `Request failed (${e.status}).`;
  }
  if (e.status === 'FETCH_ERROR') return 'Network error – check your connection.';
  if (e.status === 'TIMEOUT_ERROR') return 'The server took too long to answer. Try again.';
  return e.message ?? 'Something went wrong.';
}

/** Field errors returned by the API on 400 ({ message, fieldErrors }). */
export function fieldErrorsOf(err: unknown): Record<string, string> {
  const e = err as FetchBaseQueryError;
  return (e && typeof e.status === 'number' && (e.data as { fieldErrors?: Record<string, string> })?.fieldErrors) || {};
}

export function isConflict(err: unknown): boolean {
  return (err as FetchBaseQueryError)?.status === 409;
}
