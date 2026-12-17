import { useMemo } from 'react';
import Grid from '@mui/material/Grid2';
import { Box, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/services/api/baseQuery';
import {
  ConfidenceBar,
  DataTable,
  ErrorState,
  KpiCard,
  PageHeader,
  SectionCard,
  SectionLoader,
  SeverityChip,
  StatusBadge,
  type Column,
} from '@/design-system';
import { Severity, type Incident, type IncidentStatus } from '@/types/domain';
import { ALL_SEVERITIES, formatDuration, severityLabel } from '@/utils/format';
import { useGetIncidentCountsQuery, useGetIncidentsQuery, type IncidentFilter } from '@/features/aiops/api/aiopsApi';
import { DEFAULT_FILTERS, routeTo } from '@/constants';

const columns: Column<Incident>[] = [
  {
    id: 'severity',
    header: 'Severity',
    render: (i) => <SeverityChip severity={i.severity} />,
    sortValue: (i) => i.severity,
    width: 130,
  },
  {
    id: 'title',
    header: 'Incident',
    sortValue: (i) => i.title,
    render: (i) => (
      <Box>
        <Typography variant="body2" fontWeight={600}>
          {i.title}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {i.id} · {i.affectedServices.join(', ')}
        </Typography>
      </Box>
    ),
  },
  {
    id: 'status',
    header: 'Status',
    render: (i) => <StatusBadge status={i.status} />,
    sortValue: (i) => i.status,
    width: 140,
  },
  {
    id: 'alerts',
    header: 'Alerts',
    render: (i) => i.correlatedProblemCount,
    sortValue: (i) => i.correlatedProblemCount,
    align: 'right',
    width: 80,
  },
  {
    id: 'score',
    header: 'Correlation',
    render: (i) => <ConfidenceBar value={i.correlationScore} />,
    sortValue: (i) => i.correlationScore,
    width: 180,
  },
  { id: 'assignee', header: 'Assignee', render: (i) => i.assignee ?? '—', sortValue: (i) => i.assignee ?? '' },
  {
    id: 'age',
    header: 'Age',
    render: (i) => formatDuration(i.createdAt),
    sortValue: (i) => -new Date(i.createdAt).getTime(),
    width: 90,
  },
];

export default function IncidentsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') ?? DEFAULT_FILTERS.INCIDENT_STATUS) as NonNullable<IncidentFilter['status']>;
  const sevParam = params.get('minSeverity');
  const minSeverity =
    sevParam !== null && ALL_SEVERITIES.includes(Number(sevParam)) ? (Number(sevParam) as Severity) : undefined;
  const filter = useMemo<IncidentFilter>(
    () => ({ status, ...(minSeverity !== undefined && { minSeverity }) }),
    [status, minSeverity],
  );
  const { data, error, isLoading, refetch } = useGetIncidentsQuery(filter);
  const counts = useGetIncidentCountsQuery();

  /** Filters live in the URL so views are shareable / bookmarkable. */
  const update = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };
  const kpis: Array<{ key: IncidentStatus; label: string; tone: 'critical' | 'warning' | 'neutral' | 'good' }> = [
    { key: 'open', label: 'Open', tone: 'critical' },
    { key: 'investigating', label: 'Investigating', tone: 'warning' },
    { key: 'mitigated', label: 'Mitigated', tone: 'neutral' },
    { key: 'resolved', label: 'Resolved', tone: 'good' },
  ];

  return (
    <>
      <PageHeader
        title="Incidents"
        subtitle="Alerts grouped into incidents by the AIOps correlation engine"
        breadcrumbs={[{ label: 'AIOps' }, { label: 'Incidents' }]}
      />
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {kpis.map((k) => (
          <Grid key={k.key} size={{ xs: 6, md: 3 }}>
            <KpiCard
              label={k.label}
              value={counts.data?.[k.key] ?? '–'}
              loading={counts.isLoading}
              tone={counts.data?.[k.key] ? k.tone : 'neutral'}
              hint={status === k.key ? 'Showing these' : 'Click to filter'}
              onClick={() => update('status', k.key)}
            />
          </Grid>
        ))}
      </Grid>
      <SectionCard
        title={`Incidents${data ? ` (${data.length})` : ''}`}
        noPadding
        action={
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
            <TextField
              select
              size="small"
              label="Status"
              value={status}
              sx={{ minWidth: 160, flex: '1 1 160px' }}
              onChange={(e) => update('status', e.target.value)}
            >
              <MenuItem value="active">Active (not resolved)</MenuItem>
              <MenuItem value="open">Open</MenuItem>
              <MenuItem value="investigating">Investigating</MenuItem>
              <MenuItem value="mitigated">Mitigated</MenuItem>
              <MenuItem value="resolved">Resolved</MenuItem>
            </TextField>
            <TextField
              select
              size="small"
              label="Min severity"
              value={minSeverity ?? ''}
              sx={{ minWidth: 150, flex: '1 1 150px' }}
              onChange={(e) => update('minSeverity', e.target.value)}
            >
              <MenuItem value="">Any severity</MenuItem>
              {ALL_SEVERITIES.filter((sv) => sv >= Severity.Information).map((sv) => (
                <MenuItem key={sv} value={sv}>
                  {severityLabel[sv]}+
                </MenuItem>
              ))}
            </TextField>
          </Stack>
        }
      >
        <Box sx={{ p: isLoading || error ? 2 : 0 }}>
          {isLoading && <SectionLoader rows={8} />}
          {error && <ErrorState message={errorMessage(error)} onRetry={refetch} />}
          {data && (
            <DataTable
              caption="Incidents"
              rows={data}
              columns={columns}
              getRowId={(i) => i.id}
              initialSort={{ id: 'severity', dir: 'desc' }}
              onRowClick={(i) => navigate(routeTo.incident(i.id))}
              emptyTitle="No incidents"
              emptyDescription="No incidents match these filters."
            />
          )}
        </Box>
      </SectionCard>
    </>
  );
}
