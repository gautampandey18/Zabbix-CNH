import { api } from '@/services/api/api';
import { realtime } from '@/services/realtime/realtime';
import type {
  Host,
  MetricSeries,
  MonitoringSummary,
  Problem,
  RealtimeMessage,
  Severity,
  TimeRange,
} from '@/types/domain';
import { timeRangeToFrom } from '@/utils/format';
import { API_ENDPOINTS, LIST_ID } from '@/constants';

export interface ProblemFilter {
  minSeverity?: Severity;
  hostId?: string;
  unacknowledgedOnly?: boolean;
}

/** Pure reducer for live problem frames – exported for unit tests. */
export function applyProblemMessage(draft: Problem[], msg: RealtimeMessage, filter: ProblemFilter = {}) {
  if (msg.type === 'problem.resolved') {
    const i = draft.findIndex((p) => p.id === msg.payload.id);
    if (i >= 0) draft.splice(i, 1);
    return;
  }
  if (msg.type !== 'problem.created' && msg.type !== 'problem.updated') return;
  const p = msg.payload;
  const matches =
    (filter.minSeverity === undefined || p.severity >= filter.minSeverity) &&
    (!filter.hostId || p.hostId === filter.hostId) &&
    (!filter.unacknowledgedOnly || !p.acknowledged);
  const i = draft.findIndex((x) => x.id === p.id);
  if (!matches) {
    if (i >= 0) draft.splice(i, 1);
    return;
  }
  if (i >= 0) draft[i] = p;
  else draft.unshift(p);
}

export const monitoringApi = api.injectEndpoints({
  endpoints: (b) => ({
    getSummary: b.query<MonitoringSummary, TimeRange>({
      query: (range) => ({ url: API_ENDPOINTS.SUMMARY, params: { from: timeRangeToFrom(range) } }),
      providesTags: ['Summary'],
      async onCacheEntryAdded(_arg, { updateCachedData, cacheDataLoaded, cacheEntryRemoved }) {
        try {
          await cacheDataLoaded;
        } catch {
          return;
        }
        const off = realtime.subscribe('summary', (msg) => {
          if (msg.type === 'summary.updated') updateCachedData((d) => Object.assign(d, msg.payload));
        });
        await cacheEntryRemoved;
        off();
      },
    }),

    getHosts: b.query<Host[], { search?: string; group?: string } | void>({
      query: (params) => ({ url: API_ENDPOINTS.HOSTS, params: params ?? undefined }),
      providesTags: (res) => [
        ...(res ?? []).map((h) => ({ type: 'Host' as const, id: h.id })),
        { type: 'Host' as const, id: LIST_ID },
      ],
    }),

    getHost: b.query<Host, string>({
      query: (id) => API_ENDPOINTS.host(id),
      providesTags: (_r, _e, id) => [{ type: 'Host', id }],
    }),

    getHostMetrics: b.query<MetricSeries[], { hostId: string; range: TimeRange }>({
      query: ({ hostId, range }) => ({
        url: API_ENDPOINTS.hostMetrics(hostId),
        params: { from: timeRangeToFrom(range) },
      }),
    }),

    /** Live list: initial REST load + WebSocket deltas merged into the cache. */
    getProblems: b.query<Problem[], ProblemFilter>({
      query: (f) => ({
        url: API_ENDPOINTS.PROBLEMS,
        params: {
          ...(f.minSeverity !== undefined && { minSeverity: f.minSeverity }),
          ...(f.hostId && { hostId: f.hostId }),
          ...(f.unacknowledgedOnly && { unacknowledged: true }),
        },
      }),
      providesTags: [{ type: 'Problem', id: LIST_ID }],
      async onCacheEntryAdded(filter, { updateCachedData, cacheDataLoaded, cacheEntryRemoved }) {
        try {
          await cacheDataLoaded;
        } catch {
          return;
        }
        const off = realtime.subscribe('problems', (msg) =>
          updateCachedData((draft) => applyProblemMessage(draft, msg, filter)),
        );
        await cacheEntryRemoved;
        off();
      },
    }),

    acknowledgeProblem: b.mutation<void, { id: string; message: string; close?: boolean }>({
      query: ({ id, message, close = false }) => ({
        url: API_ENDPOINTS.ackProblem(id),
        method: 'POST',
        body: { message, close },
      }),
      // Optimistic: flip the flag in every cached problem list.
      async onQueryStarted({ id }, { dispatch, queryFulfilled, getState }) {
        const patches = monitoringApi.util
          .selectInvalidatedBy(getState(), [{ type: 'Problem', id: LIST_ID }])
          .filter((e) => e.endpointName === 'getProblems')
          .map((e) =>
            dispatch(
              monitoringApi.util.updateQueryData('getProblems', e.originalArgs as ProblemFilter, (draft) => {
                const p = draft.find((x) => x.id === id);
                if (p) p.acknowledged = true;
              }),
            ),
          );
        try {
          await queryFulfilled;
        } catch {
          patches.forEach((p) => p.undo());
        }
      },
    }),
  }),
});

export const {
  useGetSummaryQuery,
  useGetHostsQuery,
  useGetHostQuery,
  useGetHostMetricsQuery,
  useGetProblemsQuery,
  useAcknowledgeProblemMutation,
} = monitoringApi;
