import { useDeferredValue, useMemo, useState } from 'react';
import { Box, Button, InputAdornment, LinearProgress, MenuItem, Stack, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useNavigate } from 'react-router-dom';
import { errorMessage } from '@/services/api/baseQuery';
import {
  DataTable,
  ErrorState,
  PageHeader,
  SectionCard,
  SectionLoader,
  StatusBadge,
  type Column,
} from '@/design-system';
import type { Host, HostStatus } from '@/types/domain';
import { formatDateTime } from '@/utils/format';
import { useGetHostsQuery } from '@/features/monitoring/api/monitoringApi';
import { ROUTES, routeTo } from '@/constants';

function Usage({ value }: { value: number }) {
  return (
    <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 120 }}>
      <LinearProgress
        variant="determinate"
        value={value}
        sx={{ flex: 1, height: 6, borderRadius: 3 }}
        color={value > 90 ? 'error' : value > 75 ? 'warning' : 'primary'}
        aria-label={`${value}%`}
      />
      <Typography variant="caption" sx={{ width: 34, textAlign: 'right' }}>
        {Math.round(value)}%
      </Typography>
    </Stack>
  );
}

const columns: Column<Host>[] = [
  {
    id: 'status',
    header: 'Status',
    render: (h) => <StatusBadge status={h.status} />,
    sortValue: (h) => h.status,
    width: 140,
  },
  {
    id: 'name',
    header: 'Host',
    render: (h) => (
      <Typography fontWeight={600} variant="body2">
        {h.name}
      </Typography>
    ),
    sortValue: (h) => h.name,
  },
  { id: 'ip', header: 'IP', render: (h) => h.ip },
  { id: 'group', header: 'Group', render: (h) => h.group, sortValue: (h) => h.group },
  {
    id: 'problems',
    header: 'Problems',
    render: (h) => h.activeProblems,
    sortValue: (h) => h.activeProblems,
    align: 'right',
  },
  { id: 'cpu', header: 'CPU', render: (h) => <Usage value={h.cpuPct} />, sortValue: (h) => h.cpuPct },
  { id: 'mem', header: 'Memory', render: (h) => <Usage value={h.memPct} />, sortValue: (h) => h.memPct },
  { id: 'seen', header: 'Last seen', render: (h) => formatDateTime(h.lastSeen), sortValue: (h) => h.lastSeen },
];

const STATUSES: Array<{ value: '' | HostStatus; label: string }> = [
  { value: '', label: 'All statuses' },
  { value: 'up', label: 'Up' },
  { value: 'down', label: 'Down' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'unknown', label: 'Unknown' },
];

export default function HostsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const [status, setStatus] = useState<'' | HostStatus>('');
  const deferred = useDeferredValue(search.trim().toLowerCase());
  const { data, error, isLoading, refetch } = useGetHostsQuery();

  const groups = useMemo(() => [...new Set((data ?? []).map((h) => h.group))].sort(), [data]);
  const rows = useMemo(
    () =>
      (data ?? []).filter(
        (h) =>
          (!deferred || `${h.name} ${h.ip} ${h.group}`.toLowerCase().includes(deferred)) &&
          (!group || h.group === group) &&
          (!status || h.status === status),
      ),
    [data, deferred, group, status],
  );
  const filtered = !!(deferred || group || status);
  const clear = () => {
    setSearch('');
    setGroup('');
    setStatus('');
  };

  return (
    <>
      <PageHeader title="Hosts" breadcrumbs={[{ label: 'Monitoring', to: ROUTES.MONITORING }, { label: 'Hosts' }]} />
      <SectionCard
        title={`Hosts${data ? ` (${rows.length})` : ''}`}
        noPadding
        action={
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" alignItems="center">
            <TextField
              size="small"
              placeholder="Search name, IP, group"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              sx={{ flex: { xs: '1 1 100%', sm: '0 1 240px' } }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
              inputProps={{ 'aria-label': 'Search hosts' }}
            />
            <TextField
              select
              size="small"
              label="Group"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              sx={{ flex: '1 1 140px', minWidth: 140 }}
            >
              <MenuItem value="">All groups</MenuItem>
              {groups.map((g) => (
                <MenuItem key={g} value={g}>
                  {g}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as '' | HostStatus)}
              sx={{ flex: '1 1 140px', minWidth: 140 }}
            >
              {STATUSES.map((s) => (
                <MenuItem key={s.value} value={s.value}>
                  {s.label}
                </MenuItem>
              ))}
            </TextField>
            {filtered && (
              <Button size="small" onClick={clear}>
                Clear filters
              </Button>
            )}
          </Stack>
        }
      >
        <Box sx={{ p: isLoading || error ? 2 : 0 }}>
          {isLoading && <SectionLoader rows={8} />}
          {error && <ErrorState message={errorMessage(error)} onRetry={refetch} />}
          {data && (
            <DataTable
              caption="Monitored hosts"
              rows={rows}
              columns={columns}
              getRowId={(h) => h.id}
              initialSort={{ id: 'problems', dir: 'desc' }}
              onRowClick={(h) => navigate(routeTo.host(h.id))}
              emptyTitle="No hosts match these filters"
              emptyDescription="Try another search term, group or status."
            />
          )}
        </Box>
      </SectionCard>
    </>
  );
}
