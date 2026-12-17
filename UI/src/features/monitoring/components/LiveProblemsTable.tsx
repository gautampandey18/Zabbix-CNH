import { lazy, Suspense, useState } from 'react';
import { Box, Button, Chip, Link, Stack } from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { Link as RouterLink } from 'react-router-dom';
import { Can } from '@/auth/Can';
import { errorMessage } from '@/services/api/baseQuery';
import { DataTable, ErrorState, SectionLoader, SeverityChip, type Column } from '@/design-system';
import type { Problem } from '@/types/domain';
import { formatDateTime, formatDuration } from '@/utils/format';
import { useGetProblemsQuery, type ProblemFilter } from '@/features/monitoring/api/monitoringApi';
import { UI, routeTo } from '@/constants';

// Loaded only when someone clicks "Acknowledge" (keeps the problems table chunk small).
const AcknowledgeDialog = lazy(() =>
  import('@/features/monitoring/components/AcknowledgeDialog').then((m) => ({ default: m.AcknowledgeDialog })),
);

export function LiveProblemsTable({
  filter,
  pageSize = UI.TABLE_PAGE_SIZE,
  hideHost = false,
}: {
  filter: ProblemFilter;
  pageSize?: number;
  hideHost?: boolean;
}) {
  const { data, error, isLoading, refetch } = useGetProblemsQuery(filter);
  const [ackTarget, setAckTarget] = useState<Problem | null>(null);

  if (isLoading)
    return (
      <Box sx={{ p: 2 }}>
        <SectionLoader rows={5} />
      </Box>
    );
  if (error)
    return (
      <Box sx={{ p: 2 }}>
        <ErrorState message={errorMessage(error)} onRetry={refetch} />
      </Box>
    );

  const columns: Column<Problem>[] = [
    {
      id: 'severity',
      header: 'Severity',
      render: (p) => <SeverityChip severity={p.severity} />,
      sortValue: (p) => p.severity,
      width: 130,
    },
    ...(hideHost
      ? []
      : [
          {
            id: 'host',
            header: 'Host',
            sortValue: (p: Problem) => p.hostName,
            render: (p: Problem) => (
              <Link component={RouterLink} to={routeTo.host(p.hostId)}>
                {p.hostName}
              </Link>
            ),
          },
        ]),
    { id: 'name', header: 'Problem', render: (p) => p.name, sortValue: (p) => p.name },
    {
      id: 'age',
      header: 'Duration',
      render: (p) => formatDuration(p.startedAt),
      sortValue: (p) => -new Date(p.startedAt).getTime(),
      width: 110,
    },
    {
      id: 'started',
      header: 'Started',
      render: (p) => formatDateTime(p.startedAt),
      sortValue: (p) => p.startedAt,
      width: 170,
    },
    {
      id: 'ack',
      header: 'Ack',
      width: 150,
      align: 'center',
      render: (p) =>
        p.acknowledged ? (
          <Chip
            size="small"
            icon={<CheckCircleOutlineIcon />}
            label="Acknowledged"
            color="success"
            variant="outlined"
          />
        ) : (
          <Can perform="problems:ack" fallback={<Chip size="small" label="Open" variant="outlined" />}>
            <Button
              size="small"
              variant="outlined"
              onClick={(e) => {
                e.stopPropagation();
                setAckTarget(p);
              }}
            >
              Acknowledge
            </Button>
          </Can>
        ),
    },
  ];

  return (
    <Stack>
      <DataTable
        caption="Active problems"
        rows={data ?? []}
        columns={columns}
        getRowId={(p) => p.id}
        initialSort={{ id: 'severity', dir: 'desc' }}
        pageSize={pageSize}
        emptyTitle="No active problems"
        emptyDescription="Everything matching this filter is healthy."
      />
      {ackTarget && (
        <Suspense fallback={null}>
          <AcknowledgeDialog problem={ackTarget} onClose={() => setAckTarget(null)} />
        </Suspense>
      )}
    </Stack>
  );
}
