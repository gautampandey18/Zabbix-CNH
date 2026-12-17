import type {
  ConnectionTestResult,
  DevAction,
  IntegrationTarget,
  IntegrationsStatus,
  NotificationItem,
  SearchResults,
} from '@zabbix-cnh/contracts';
import { api } from '@/services/api/api';
import { API_ENDPOINTS } from '@/constants';

/** Header tools (search, notifications), Integrations page and developer tools. */
export const platformApi = api.injectEndpoints({
  endpoints: (b) => ({
    search: b.query<SearchResults, string>({
      query: (q) => ({ url: API_ENDPOINTS.SEARCH, params: { q } }),
      keepUnusedDataFor: 30,
    }),
    getNotifications: b.query<NotificationItem[], void>({
      query: () => API_ENDPOINTS.NOTIFICATIONS,
      providesTags: ['Notification'],
    }),
    getIntegrations: b.query<IntegrationsStatus, void>({
      query: () => API_ENDPOINTS.INTEGRATIONS,
      providesTags: ['Integration'],
    }),
    testConnection: b.mutation<ConnectionTestResult, IntegrationTarget>({
      query: (target) => ({ url: API_ENDPOINTS.INTEGRATIONS_TEST, method: 'POST', body: { target } }),
      invalidatesTags: ['Integration'],
    }),
    devSimulate: b.mutation<{ ok: true; message: string }, { action: DevAction; severity?: number }>({
      query: (body) => ({ url: API_ENDPOINTS.DEV_SIMULATE, method: 'POST', body }),
    }),
  }),
});

export const {
  useSearchQuery,
  useGetNotificationsQuery,
  useGetIntegrationsQuery,
  useTestConnectionMutation,
  useDevSimulateMutation,
} = platformApi;
