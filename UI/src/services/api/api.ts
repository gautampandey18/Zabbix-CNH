import { createApi } from '@reduxjs/toolkit/query/react';
import { baseQuery } from '@/services/api/baseQuery';
import { API_TAGS } from '@/constants';

/**
 * Tenant-scoped API. Every request carries X-Tenant-Id (see baseQuery);
 * the whole cache is reset when the tenant changes (see store listener),
 * so no data from tenant A can ever render under tenant B.
 * Feature endpoints are injected from monitoringApi.ts / aiopsApi.ts.
 */
export const api = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: API_TAGS,
  endpoints: () => ({}),
});
