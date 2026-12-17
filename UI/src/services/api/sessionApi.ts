import { createApi } from '@reduxjs/toolkit/query/react';
import type { CurrentUser } from '@/types/domain';
import { baseQuery } from '@/services/api/baseQuery';
import { tenantsLoaded } from '@/store/tenantSlice';
import { API_ENDPOINTS } from '@/constants';

/**
 * User/session data lives in its own API slice so it is NOT reset when
 * the user switches tenant (unlike the tenant-scoped `api`).
 */
export const sessionApi = createApi({
  reducerPath: 'sessionApi',
  baseQuery,
  endpoints: (b) => ({
    getMe: b.query<CurrentUser, void>({
      query: () => API_ENDPOINTS.ME,
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(tenantsLoaded({ tenants: data.tenants, defaultTenantId: data.defaultTenantId }));
        } catch {
          /* surfaced by SessionGate */
        }
      },
    }),
  }),
});

export const { useGetMeQuery } = sessionApi;
