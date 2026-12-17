import { useMemo } from 'react';
import Grid from '@mui/material/Grid2';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { Link } from '@mui/material';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { timeRangeChanged } from '@/store/uiSlice';
import { errorMessage } from '@/services/api/baseQuery';
import { EChart, ErrorState, KpiCard, PageHeader, SectionCard, SectionLoader, TimeRangeSelect } from '@/design-system';
import { formatPct } from '@/utils/format';
import { useGetSummaryQuery } from '@/features/monitoring/api/monitoringApi';
import { availabilityOption, severityBarOption } from '@/features/monitoring/charts/chartOptions';
import { LiveProblemsTable } from '@/features/monitoring/components/LiveProblemsTable';
import { Severity } from '@/types/domain';
import { ROUTES, UI } from '@/constants';

export default function MonitoringOverviewPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const range = useAppSelector((s) => s.ui.timeRange);
  const { data, error, isLoading, isFetching, refetch } = useGetSummaryQuery(range, {
    pollingInterval: UI.SUMMARY_POLLING_MS,
  });

  const sevOption = useMemo(() => (data ? severityBarOption(data.problemsBySeverity) : undefined), [data]);
  const availOption = useMemo(() => (data ? availabilityOption(data.availabilityTrend) : undefined), [data]);

  return (
    <>
      <PageHeader
        title="Monitoring overview"
        subtitle="Zabbix health across hosts in the selected tenant"
        actions={<TimeRangeSelect value={range} onChange={(r) => dispatch(timeRangeChanged(r))} />}
      />

      {error && <ErrorState message={errorMessage(error)} onRetry={refetch} />}

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 6, md: 3 }}>
          <KpiCard
            label="Hosts monitored"
            value={data?.hostsTotal ?? '–'}
            loading={isLoading}
            onClick={() => navigate(ROUTES.HOSTS)}
          />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <KpiCard
            label="Hosts down"
            value={data?.hostsDown ?? '–'}
            loading={isLoading}
            tone={data && data.hostsDown > 0 ? 'critical' : 'good'}
          />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <KpiCard
            label="Active problems"
            value={data?.activeProblems ?? '–'}
            loading={isLoading}
            tone={data && data.activeProblems > 0 ? 'warning' : 'good'}
            onClick={() => navigate(ROUTES.PROBLEMS)}
          />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <KpiCard
            label={`Availability (${range})`}
            value={data ? formatPct(data.availabilityPct, 2) : '–'}
            loading={isLoading}
            tone={data && data.availabilityPct < 99.5 ? 'warning' : 'good'}
            hint="SLA target 99.5%"
          />
        </Grid>
      </Grid>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, md: 5 }}>
          <SectionCard title="Problems by severity">
            {sevOption ? (
              <EChart
                option={sevOption}
                height={260}
                ariaLabel="Bar chart of active problems by severity"
                loading={isFetching}
              />
            ) : (
              <SectionLoader rows={5} />
            )}
          </SectionCard>
        </Grid>
        <Grid size={{ xs: 12, md: 7 }}>
          <SectionCard title="Availability trend">
            {availOption ? (
              <EChart
                option={availOption}
                height={260}
                ariaLabel="Line chart of availability over time against SLA target"
                loading={isFetching}
              />
            ) : (
              <SectionLoader rows={5} />
            )}
          </SectionCard>
        </Grid>
      </Grid>

      <SectionCard
        title="Live high-severity problems"
        noPadding
        action={
          <Link component={RouterLink} to={ROUTES.PROBLEMS} variant="body2" fontWeight={600}>
            View all problems
          </Link>
        }
      >
        <LiveProblemsTable filter={{ minSeverity: Severity.High }} pageSize={UI.PREVIEW_TABLE_SIZE} />
      </SectionCard>
    </>
  );
}
