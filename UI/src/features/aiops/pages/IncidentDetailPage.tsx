import { lazy, Suspense, useState } from 'react';
import Grid from '@mui/material/Grid2';
import { Box, Button, MenuItem, Stack, Tab, Tabs, TextField, Tooltip, Typography } from '@mui/material';
import { useParams } from 'react-router-dom';
import { LIMITS, STATUS_TRANSITIONS } from '@zabbix-cnh/contracts';
import { usePermission } from '@/auth/Can';
import { errorMessage } from '@/services/api/baseQuery';
import { useAppDispatch } from '@/store/hooks';
import { toastShown } from '@/store/uiSlice';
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
} from '@/design-system';
import type { IncidentStatus, Problem } from '@/types/domain';
import { formatDateTime, formatDuration } from '@/utils/format';
import {
  Timeline,
  TimelineConnector,
  TimelineContent,
  TimelineDot,
  TimelineItem,
  TimelineOppositeContent,
  TimelineSeparator,
} from '@/features/aiops/components/Timeline';
import { useGetIncidentQuery, useUpdateIncidentMutation } from '@/features/aiops/api/aiopsApi';
import { ROUTES } from '@/constants';

// Lazy chunks: dialogs, comment form and the R2 analysis tabs load only when used.
const ResolveDialog = lazy(() =>
  import('@/features/aiops/components/StatusDialogs').then((m) => ({ default: m.ResolveDialog })),
);
const ReopenDialog = lazy(() =>
  import('@/features/aiops/components/StatusDialogs').then((m) => ({ default: m.ReopenDialog })),
);
const CorrelationGraphPanel = lazy(() =>
  import('@/features/aiops/components/CorrelationGraphPanel').then((m) => ({ default: m.CorrelationGraphPanel })),
);
const RootCausePanel = lazy(() =>
  import('@/features/aiops/components/RootCausePanel').then((m) => ({ default: m.RootCausePanel })),
);
const CommentForm = lazy(() =>
  import('@/features/aiops/components/CommentForm').then((m) => ({ default: m.CommentForm })),
);

const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function IncidentDetailPage() {
  const { incidentId = '' } = useParams();
  const dispatch = useAppDispatch();
  const { data, error, isLoading, refetch } = useGetIncidentQuery(incidentId);
  const [update, { isLoading: saving }] = useUpdateIncidentMutation();
  const canUpdate = usePermission('incidents:update');
  const canAssign = usePermission('incidents:assign');
  const canCorrelate = usePermission('correlation:read');
  const canRca = usePermission('rca:read');
  const [tab, setTab] = useState<'overview' | 'correlation' | 'rca'>('overview');
  const [dialog, setDialog] = useState<'resolve' | 'reopen' | null>(null);

  if (isLoading) return <SectionLoader rows={10} />;
  if (error || !data) return <ErrorState message={errorMessage(error)} onRetry={refetch} />;

  const resolved = data.status === 'resolved';
  const reopenAllowed = resolved && Date.now() - Date.parse(data.resolvedAt ?? '') < LIMITS.reopenWindowMs;
  const nextStatuses = STATUS_TRANSITIONS[data.status].filter((s) => s !== 'resolved' && s !== 'open');

  const save = async (patch: { status?: IncidentStatus; assignee?: string }, ok: string) => {
    try {
      await update({ id: data.id, version: data.version, ...patch }).unwrap();
      dispatch(toastShown('success', ok));
    } catch (e) {
      dispatch(toastShown('error', errorMessage(e)));
      refetch();
    }
  };

  return (
    <>
      <PageHeader
        title={data.title}
        subtitle={`${data.id} · opened ${formatDateTime(data.createdAt)} · ${data.affectedServices.join(', ')}`}
        breadcrumbs={[{ label: 'AIOps' }, { label: 'Incidents', to: ROUTES.INCIDENTS }, { label: data.id }]}
        actions={
          <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
            {!canUpdate || resolved ? (
              <StatusBadge status={data.status} />
            ) : (
              <TextField
                select
                size="small"
                label="Status"
                value={data.status}
                disabled={saving}
                sx={{ minWidth: 170 }}
                onChange={(e) =>
                  save({ status: e.target.value as IncidentStatus }, `Incident moved to ${label(e.target.value)}`)
                }
              >
                <MenuItem value={data.status}>{label(data.status)}</MenuItem>
                {nextStatuses.map((s) => (
                  <MenuItem key={s} value={s}>
                    {label(s)}
                  </MenuItem>
                ))}
              </TextField>
            )}
            {canAssign && !resolved ? (
              <TextField
                select
                size="small"
                label="Assignee"
                value={data.assignee ?? ''}
                disabled={saving}
                sx={{ minWidth: 170 }}
                onChange={(e) =>
                  save(
                    { assignee: e.target.value },
                    e.target.value ? `Assigned to ${e.target.value}` : 'Incident unassigned',
                  )
                }
              >
                <MenuItem value="">Unassigned</MenuItem>
                {(data.assignees ?? []).map((u) => (
                  <MenuItem key={u} value={u}>
                    {u}
                  </MenuItem>
                ))}
              </TextField>
            ) : (
              <Typography variant="body2" color="text.secondary">
                Assignee: {data.assignee ?? 'Unassigned'}
              </Typography>
            )}
            {canUpdate && !resolved && (
              <Button variant="contained" onClick={() => setDialog('resolve')}>
                Resolve…
              </Button>
            )}
            {canUpdate && resolved && (
              <Tooltip title={reopenAllowed ? '' : 'Resolved more than 7 days ago – create a new incident instead'}>
                <span>
                  <Button variant="outlined" disabled={!reopenAllowed} onClick={() => setDialog('reopen')}>
                    Reopen…
                  </Button>
                </span>
              </Tooltip>
            )}
          </Stack>
        }
      />

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 6, md: 3 }}>
          <KpiCard label="Severity" value={<SeverityChip severity={data.severity} size="medium" />} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <KpiCard
            label="Correlated alerts"
            value={data.correlatedProblemCount}
            hint={`${data.activeProblemCount} still active`}
          />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <KpiCard
            label={resolved ? 'Resolved' : 'Age'}
            value={resolved ? formatDateTime(data.resolvedAt ?? data.updatedAt) : formatDuration(data.createdAt)}
          />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <KpiCard label="Grouping confidence" value={<ConfidenceBar value={data.correlationScore} />} />
        </Grid>
      </Grid>

      <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="overview" label="Overview" />
        {canCorrelate && <Tab value="correlation" label="Correlation" />}
        {canRca && <Tab value="rca" label="Root cause" />}
      </Tabs>

      {tab === 'overview' && (
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 7 }}>
            <Stack spacing={2}>
              <SectionCard title="Summary">
                <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
                  {data.summary}
                </Typography>
                {data.resolutionNote && (
                  <Typography variant="body2" sx={{ mt: 1 }}>
                    <strong>Resolution:</strong> {data.resolutionNote}
                  </Typography>
                )}
              </SectionCard>
              <SectionCard title={`Correlated problems (${data.problems.length})`} noPadding>
                <DataTable<Problem>
                  caption="Problems correlated into this incident"
                  rows={data.problems}
                  getRowId={(p) => p.id}
                  initialSort={{ id: 'sev', dir: 'desc' }}
                  emptyTitle="No problems"
                  columns={[
                    {
                      id: 'sev',
                      header: 'Severity',
                      render: (p) => <SeverityChip severity={p.severity} />,
                      sortValue: (p) => p.severity,
                    },
                    { id: 'host', header: 'Host', render: (p) => p.hostName, sortValue: (p) => p.hostName },
                    { id: 'name', header: 'Problem', render: (p) => p.name },
                    {
                      id: 'state',
                      header: 'State',
                      render: (p) => (p.resolvedAt ? 'Recovered' : 'Active'),
                      sortValue: (p) => (p.resolvedAt ? 1 : 0),
                    },
                    {
                      id: 'at',
                      header: 'Started',
                      render: (p) => formatDateTime(p.startedAt),
                      sortValue: (p) => p.startedAt,
                    },
                  ]}
                />
              </SectionCard>
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 5 }}>
            <SectionCard title="Timeline">
              <Timeline>
                {data.timeline.map((t, i) => (
                  <TimelineItem key={`${t.at}-${i}`}>
                    <TimelineOppositeContent>{formatDateTime(t.at)}</TimelineOppositeContent>
                    <TimelineSeparator>
                      <TimelineDot kind={t.kind} />
                      {i < data.timeline.length - 1 && <TimelineConnector />}
                    </TimelineSeparator>
                    <TimelineContent>
                      <Typography variant="body2" sx={{ whiteSpace: 'pre-line', wordBreak: 'break-word' }}>
                        {t.text}
                      </Typography>
                      {t.author && (
                        <Typography variant="caption" color="text.secondary">
                          {t.author}
                        </Typography>
                      )}
                    </TimelineContent>
                  </TimelineItem>
                ))}
              </Timeline>
              {canUpdate && (
                <Box sx={{ mt: 2 }}>
                  <Suspense fallback={null}>
                    <CommentForm incidentId={data.id} />
                  </Suspense>
                </Box>
              )}
            </SectionCard>
          </Grid>
        </Grid>
      )}

      {tab === 'correlation' && canCorrelate && (
        <SectionCard title="Correlation graph">
          <Suspense fallback={<SectionLoader rows={6} />}>
            <CorrelationGraphPanel incidentId={data.id} />
          </Suspense>
        </SectionCard>
      )}
      {tab === 'rca' && canRca && (
        <SectionCard title="Root-cause hypotheses">
          <Suspense fallback={<SectionLoader rows={4} />}>
            <RootCausePanel incidentId={data.id} />
          </Suspense>
        </SectionCard>
      )}

      <Suspense fallback={null}>
        {dialog === 'resolve' && (
          <ResolveDialog incident={data} open onClose={() => setDialog(null)} canReadRca={canRca} />
        )}
        {dialog === 'reopen' && <ReopenDialog incident={data} open onClose={() => setDialog(null)} />}
      </Suspense>
    </>
  );
}
