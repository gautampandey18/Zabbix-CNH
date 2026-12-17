import { useMemo } from 'react';
import Grid from '@mui/material/Grid2';
import { Stack, Typography } from '@mui/material';
import { useParams } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { timeRangeChanged } from '@/store/uiSlice';
import { errorMessage } from '@/services/api/baseQuery';
import {
  EChart,
  EmptyState,
  ErrorState,
  KpiCard,
  PageHeader,
  SectionCard,
  SectionLoader,
  StatusBadge,
  TimeRangeSelect,
} from '@/design-system';
import { formatPct } from '@/utils/format';
import { useGetHostMetricsQuery, useGetHostQuery } from '@/features/monitoring/api/monitoringApi';
import { metricsOption } from '@/features/monitoring/charts/chartOptions';
import { LiveProblemsTable } from '@/features/monitoring/components/LiveProblemsTable';
import { ROUTES, UI } from '@/constants';

export default function HostDetailPage() {
  const { hostId = '' } = useParams();
  const dispatch = useAppDispatch();
  const range = useAppSelector((s) => s.ui.timeRange);
  const host = useGetHostQuery(hostId);
  const metrics = useGetHostMetricsQuery({ hostId, range });

  // Group series by unit so % and bytes don't share one axis.
  const charts = useMemo(() => {
    const byUnit = new Map<string, typeof metrics.data>();
    (metrics.data ?? []).forEach((s) => byUnit.set(s.unit, [...(byUnit.get(s.unit) ?? []), s]));
    return [...byUnit.entries()].map(([unit, series]) => ({ unit, option: metricsOption(series ?? []) }));
  }, [metrics.data]);

  if (host.error) return <ErrorState message={errorMessage(host.error)} onRetry={host.refetch} />;
  const h = host.data;

  return (
    <>
      <PageHeader
        title={h?.name ?? 'Host'}
        subtitle={h ? `${h.ip} · ${h.group}` : undefined}
        breadcrumbs={[
          { label: 'Monitoring', to: ROUTES.MONITORING },
          { label: 'Hosts', to: ROUTES.HOSTS },
          { label: h?.name ?? hostId },
        ]}
        actions={<TimeRangeSelect value={range} onChange={(r) => dispatch(timeRangeChanged(r))} />}
      />

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 6, md: 3 }}>
          <KpiCard label="Status" loading={host.isLoading} value={h ? <StatusBadge status={h.status} /> : '–'} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <KpiCard
            label="Active problems"
            loading={host.isLoading}
            value={h?.activeProblems ?? '–'}
            tone={h && h.activeProblems > 0 ? 'warning' : 'good'}
          />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <KpiCard
            label="CPU"
            loading={host.isLoading}
            value={h ? formatPct(h.cpuPct, 0) : '–'}
            tone={h && h.cpuPct > 90 ? 'critical' : 'neutral'}
          />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <KpiCard
            label="Memory"
            loading={host.isLoading}
            value={h ? formatPct(h.memPct, 0) : '–'}
            tone={h && h.memPct > 90 ? 'critical' : 'neutral'}
          />
        </Grid>
      </Grid>

      <Stack spacing={2}>
        {metrics.isLoading && (
          <SectionCard title="Metrics">
            <SectionLoader rows={6} />
          </SectionCard>
        )}
        {metrics.error && <ErrorState message={errorMessage(metrics.error)} onRetry={metrics.refetch} />}
        {metrics.data && charts.length === 0 && (
          <SectionCard title="Metrics">
            <EmptyState title="No metric history for this range" />
          </SectionCard>
        )}
        {charts.map((c) => (
          <SectionCard key={c.unit} title={`Metrics (${c.unit || 'value'})`}>
            <EChart
              option={c.option}
              height={280}
              ariaLabel={`Line chart of host metrics measured in ${c.unit}`}
              loading={metrics.isFetching}
            />
          </SectionCard>
        ))}
        <SectionCard title="Problems on this host" noPadding>
          <LiveProblemsTable filter={{ hostId }} hideHost pageSize={UI.PREVIEW_TABLE_SIZE} />
        </SectionCard>
        <Typography variant="caption" color="text.secondary">
          Data source: Zabbix via AIOps API
        </Typography>
      </Stack>
    </>
  );
}
