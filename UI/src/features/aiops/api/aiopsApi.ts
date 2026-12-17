import { api } from '@/services/api/api';
import { realtime } from '@/services/realtime/realtime';
import type {
  CorrelationGraph,
  Incident,
  IncidentDetail,
  IncidentStatus,
  RootCauseAnalysis,
  Severity,
} from '@/types/domain';
import type { IncidentCounts } from '@zabbix-cnh/contracts';
import { API_ENDPOINTS, LIST_ID } from '@/constants';

export interface IncidentFilter {
  status?: IncidentStatus | 'active';
  minSeverity?: Severity;
}

/** PATCH body – mirrors validateStatusChange() in @zabbix-cnh/contracts (the API enforces it). */
export interface IncidentUpdate {
  id: string;
  version: number;
  status?: IncidentStatus;
  assignee?: string;
  rootCauseId?: string;
  resolutionNote?: string;
  acceptActiveProblems?: boolean;
  reopenReason?: string;
}

export interface RcaFeedback {
  incidentId: string;
  candidateId: string;
  verdict: 'confirmed' | 'rejected';
  reason?: string;
  details?: string;
}

export const aiopsApi = api.injectEndpoints({
  endpoints: (b) => ({
    getIncidentCounts: b.query<IncidentCounts, void>({
      query: () => API_ENDPOINTS.INCIDENT_COUNTS,
      providesTags: [{ type: 'Incident' as const, id: 'COUNTS' }],
      // Any live incident change may move the numbers – refetch (cheap GROUP BY).
      async onCacheEntryAdded(_arg, { dispatch, cacheDataLoaded, cacheEntryRemoved }) {
        try {
          await cacheDataLoaded;
        } catch {
          return;
        }
        const off = realtime.subscribe('incidents', () => {
          dispatch(api.util.invalidateTags([{ type: 'Incident', id: 'COUNTS' }]));
        });
        await cacheEntryRemoved;
        off();
      },
    }),
    getIncidents: b.query<Incident[], IncidentFilter>({
      query: (f) => ({ url: API_ENDPOINTS.INCIDENTS, params: f }),
      providesTags: (res) => [
        ...(res ?? []).map((i) => ({ type: 'Incident' as const, id: i.id })),
        { type: 'Incident' as const, id: LIST_ID },
      ],
      async onCacheEntryAdded(filter, { updateCachedData, cacheDataLoaded, cacheEntryRemoved }) {
        try {
          await cacheDataLoaded;
        } catch {
          return;
        }
        const off = realtime.subscribe('incidents', (msg) => {
          if (msg.type !== 'incident.created' && msg.type !== 'incident.updated') return;
          const inc = msg.payload;
          const matches =
            (!filter.status ||
              (filter.status === 'active' ? inc.status !== 'resolved' : inc.status === filter.status)) &&
            (filter.minSeverity === undefined || inc.severity >= filter.minSeverity);
          updateCachedData((draft) => {
            const i = draft.findIndex((x) => x.id === inc.id);
            if (!matches) {
              if (i >= 0) draft.splice(i, 1);
            } else if (i >= 0) draft[i] = inc;
            else draft.unshift(inc);
          });
        });
        await cacheEntryRemoved;
        off();
      },
    }),

    getIncident: b.query<IncidentDetail, string>({
      query: (id) => API_ENDPOINTS.incident(id),
      providesTags: (_r, _e, id) => [{ type: 'Incident', id }],
      // Someone else changed it → refetch the detail (timeline, problems, version).
      async onCacheEntryAdded(id, { cacheDataLoaded, cacheEntryRemoved, dispatch, getCacheEntry }) {
        try {
          await cacheDataLoaded;
        } catch {
          return;
        }
        const off = realtime.subscribe('incidents', (msg) => {
          if (
            msg.type === 'incident.updated' &&
            msg.payload.id === id &&
            msg.payload.version !== getCacheEntry().data?.version
          ) {
            dispatch(aiopsApi.util.invalidateTags([{ type: 'Incident', id }]));
          }
        });
        await cacheEntryRemoved;
        off();
      },
    }),

    updateIncident: b.mutation<Incident, IncidentUpdate>({
      query: ({ id, ...body }) => ({ url: API_ENDPOINTS.incident(id), method: 'PATCH', body }),
      // Write the saved incident (new version, status, assignee) into the detail cache straight away, so a second
      // edit made before the refetch lands is sent with the current version instead of failing with 409.
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(aiopsApi.util.updateQueryData('getIncident', id, (draft) => Object.assign(draft, data)));
        } catch {
          /* the page shows the error and refetches */
        }
      },
      invalidatesTags: (_r, _e, { id }) => [
        { type: 'Incident', id },
        { type: 'Incident', id: LIST_ID },
        { type: 'Incident', id: 'COUNTS' },
      ],
    }),

    addComment: b.mutation<void, { id: string; text: string }>({
      query: ({ id, text }) => ({ url: API_ENDPOINTS.incidentComments(id), method: 'POST', body: { text } }),
      invalidatesTags: (_r, _e, { id }) => [{ type: 'Incident', id }],
    }),

    getCorrelation: b.query<CorrelationGraph, string>({
      query: (incidentId) => API_ENDPOINTS.correlation(incidentId),
      providesTags: (_r, _e, id) => [{ type: 'Correlation', id }],
    }),

    getRootCause: b.query<RootCauseAnalysis, string>({
      query: (incidentId) => API_ENDPOINTS.rootCause(incidentId),
      providesTags: (_r, _e, id) => [{ type: 'RootCause', id }],
      async onCacheEntryAdded(incidentId, { updateCachedData, cacheDataLoaded, cacheEntryRemoved }) {
        try {
          await cacheDataLoaded;
        } catch {
          return;
        }
        const off = realtime.subscribe('rca', (msg) => {
          if (msg.type === 'rca.updated' && msg.payload.incidentId === incidentId) updateCachedData(() => msg.payload);
        });
        await cacheEntryRemoved;
        off();
      },
    }),

    sendRcaFeedback: b.mutation<void, RcaFeedback>({
      query: ({ incidentId, ...body }) => ({ url: API_ENDPOINTS.rcaFeedback(incidentId), method: 'POST', body }),
    }),
  }),
});

export const {
  useGetIncidentCountsQuery,
  useGetIncidentsQuery,
  useGetIncidentQuery,
  useUpdateIncidentMutation,
  useAddCommentMutation,
  useGetCorrelationQuery,
  useGetRootCauseQuery,
  useSendRcaFeedbackMutation,
} = aiopsApi;
