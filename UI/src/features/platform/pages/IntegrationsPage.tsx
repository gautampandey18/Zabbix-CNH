import { useState, type ReactNode } from 'react';
import Grid from '@mui/material/Grid2';
import { Alert, Box, Button, Chip, CircularProgress, LinearProgress, Link, Stack, Typography } from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { Link as RouterLink } from 'react-router-dom';
import type { ConnectionTestResult, IntegrationTarget, TopicStatus } from '@zabbix-cnh/contracts';
import type { Severity } from '@/types/domain';
import { errorMessage } from '@/services/api/baseQuery';
import { DataTable, ErrorState, PageHeader, SectionCard, SectionLoader, type Column } from '@/design-system';
import { useAppSelector } from '@/store/hooks';
import { selectActiveTenant } from '@/store/tenantSlice';
import { useGetIntegrationsQuery, useTestConnectionMutation } from '@/features/platform/api/platformApi';
import { formatDateTime, severityLabel } from '@/utils/format';
import { UI, routeTo } from '@/constants';

const FLOW = [
  'Zabbix 7 server',
  'Kafka connector',
  'zabbix.events.raw',
  'AIOps engine',
  'aiops.* topics',
  'WebSocket gateway',
  'This portal',
];

function Kv({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <Box
      component="dl"
      sx={{
        display: 'grid',
        gridTemplateColumns: 'minmax(110px, auto) 1fr',
        columnGap: 2,
        rowGap: 0.75,
        m: 0,
        fontSize: 14,
        '& dt': { color: 'text.secondary' },
        '& dd': { m: 0, fontWeight: 500, overflowWrap: 'anywhere' },
      }}
    >
      {rows.map(([k, v]) => [<dt key={`${k}-k`}>{k}</dt>, <dd key={`${k}-v`}>{v}</dd>])}
    </Box>
  );
}

function StatusChip({
  ok,
  okLabel = 'Connected',
  badLabel = 'Unavailable',
}: {
  ok: boolean;
  okLabel?: string;
  badLabel?: string;
}) {
  return <Chip size="small" variant="outlined" color={ok ? 'success' : 'error'} label={ok ? okLabel : badLabel} />;
}

function TestResult({ result }: { result?: ConnectionTestResult }) {
  if (!result) return null;
  return (
    <Alert severity={result.ok ? 'success' : 'error'} role="status">
      {result.message}
    </Alert>
  );
}

function lagColor(lag: number): 'success' | 'warning' | 'error' {
  return lag > UI.LAG_CRITICAL ? 'error' : lag > UI.LAG_WARNING ? 'warning' : 'success';
}

const topicColumns: Column<TopicStatus>[] = [
  {
    id: 'name',
    header: 'Topic',
    render: (t) => (
      <Typography variant="body2" fontWeight={600}>
        {t.name}
      </Typography>
    ),
    sortValue: (t) => t.name,
  },
  { id: 'partitions', header: 'Partitions', render: (t) => t.partitions ?? 'n/a', align: 'right' },
  { id: 'groups', header: 'Consumer groups', render: (t) => t.consumerGroups.join(', ') || '—' },
  {
    id: 'rate',
    header: 'Msgs / s',
    render: (t) => (t.messagesPerSec === null ? '…' : t.messagesPerSec.toLocaleString()),
    sortValue: (t) => t.messagesPerSec ?? 0,
    align: 'right',
  },
  {
    id: 'total',
    header: 'Messages',
    render: (t) => t.totalMessages?.toLocaleString() ?? '—',
    sortValue: (t) => t.totalMessages ?? 0,
    align: 'right',
  },
  {
    id: 'lag',
    header: 'Consumer lag',
    sortValue: (t) => t.lag ?? 0,
    width: 200,
    render: (t) =>
      t.lag === null ? (
        '—'
      ) : (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 140 }}>
          <LinearProgress
            variant="determinate"
            value={Math.min(100, (t.lag / UI.LAG_CRITICAL) * 100)}
            color={lagColor(t.lag)}
            sx={{ flex: 1, height: 6, borderRadius: 3 }}
            aria-label={`Lag ${t.lag} messages`}
          />
          <Typography variant="body2" sx={{ minWidth: 40, textAlign: 'right' }}>
            {t.lag.toLocaleString()}
          </Typography>
        </Stack>
      ),
  },
];

/** Health of every link in Zabbix → Kafka → AIOps → WebSocket → portal, refreshed every few seconds. */
export default function IntegrationsPage() {
  const tenant = useAppSelector(selectActiveTenant);
  const { data, error, isLoading, refetch } = useGetIntegrationsQuery(undefined, {
    pollingInterval: UI.INTEGRATIONS_POLL_MS,
  });
  const [test] = useTestConnectionMutation();
  const [results, setResults] = useState<Partial<Record<IntegrationTarget, ConnectionTestResult>>>({});
  const [busy, setBusy] = useState<IntegrationTarget | null>(null);

  const run = async (target: IntegrationTarget) => {
    setBusy(target);
    try {
      const r = await test(target).unwrap();
      setResults((s) => ({ ...s, [target]: r }));
    } catch (e) {
      setResults((s) => ({ ...s, [target]: { target, ok: false, latencyMs: 0, message: errorMessage(e) } }));
    } finally {
      setBusy(null);
    }
  };
  const testButton = (target: IntegrationTarget, label: string) => (
    <Button
      variant="outlined"
      size="small"
      onClick={() => run(target)}
      disabled={busy !== null}
      startIcon={busy === target ? <CircularProgress size={14} /> : undefined}
    >
      {busy === target ? 'Testing…' : label}
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Integrations"
        subtitle={`How data reaches this portal for ${tenant?.name ?? 'the selected tenant'}`}
        breadcrumbs={[{ label: 'Platform' }, { label: 'Integrations' }]}
      />
      {isLoading && <SectionLoader rows={8} />}
      {error && <ErrorState message={errorMessage(error)} onRetry={refetch} />}
      {data && (
        <Stack spacing={2}>
          <SectionCard title="Data flow">
            <Stack
              direction="row"
              useFlexGap
              flexWrap="wrap"
              alignItems="center"
              gap={1}
              aria-label="Data flow from Zabbix to this portal"
            >
              {FLOW.map((step, i) => (
                <Stack key={step} direction="row" alignItems="center" gap={1}>
                  <Chip label={step} variant="outlined" sx={{ fontWeight: 600 }} />
                  {i < FLOW.length - 1 && <ArrowForwardIcon fontSize="small" color="disabled" aria-hidden />}
                </Stack>
              ))}
            </Stack>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1.5 }}>
              Runtime:{' '}
              {data.runtime === 'local'
                ? 'local (no Docker) – embedded database and in-process event bus'
                : 'services – Kafka / Event Hubs and PostgreSQL'}
              {' · '}checked {formatDateTime(data.checkedAt)}
            </Typography>
          </SectionCard>

          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 6 }}>
              <SectionCard title="Zabbix API" action={<StatusChip ok={data.zabbix.ok} />}>
                <Stack spacing={1.5}>
                  <Kv
                    rows={[
                      ['Endpoint', data.zabbix.endpoint],
                      ['Version', data.zabbix.version ? `${data.zabbix.version} (apiinfo.version)` : '—'],
                      ['Latency', data.zabbix.latencyMs !== null ? `${data.zabbix.latencyMs} ms` : '—'],
                      ['Auth', 'API token (Bearer), stored in Key Vault'],
                      ['Host groups', `${data.zabbix.hostGroups} mapped to this tenant`],
                    ]}
                  />
                  {data.zabbix.error && <Alert severity="error">{data.zabbix.error}</Alert>}
                  <TestResult result={results.zabbix} />
                  <Box>{testButton('zabbix', 'Test connection')}</Box>
                </Stack>
              </SectionCard>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <SectionCard title="WebSocket gateway" action={<StatusChip ok={data.realtime.ok} okLabel="Healthy" />}>
                <Stack spacing={1.5}>
                  <Kv
                    rows={[
                      ['Endpoint', data.realtime.endpoint],
                      ['Open connections', data.realtime.connections ?? '—'],
                      ['Last sequence', data.realtime.lastSequence ?? '—'],
                      ['Epoch', data.realtime.epoch ?? '—'],
                      ['Messages sent', data.realtime.messagesSent?.toLocaleString() ?? '—'],
                    ]}
                  />
                  {data.realtime.error && <Alert severity="error">{data.realtime.error}</Alert>}
                  <TestResult result={results.realtime} />
                  <Box>{testButton('realtime', 'Check gateway')}</Box>
                </Stack>
              </SectionCard>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <SectionCard title="ITSM connector" action={<StatusChip ok={data.itsm.ok} />}>
                <Stack spacing={1.5}>
                  <Kv
                    rows={[
                      ['Endpoint', data.itsm.endpoint],
                      ['Latency', data.itsm.latencyMs !== null ? `${data.itsm.latencyMs} ms` : '—'],
                      [
                        'Rule',
                        `${severityLabel[data.itsm.minSeverity as Severity] ?? data.itsm.minSeverity} or higher incidents open a ticket`,
                      ],
                      [
                        'Tickets',
                        data.itsm.tickets === null
                          ? '—'
                          : `${data.itsm.tickets} for this tenant · ${data.itsm.openTickets} open`,
                      ],
                    ]}
                  />
                  {data.itsm.recent.length > 0 && (
                    <Box>
                      <Typography variant="subtitle2" component="h3" sx={{ mb: 0.75 }}>
                        Recent tickets
                      </Typography>
                      <Kv
                        rows={data.itsm.recent.map((tk): [string, ReactNode] => [
                          tk.number,
                          <>
                            <Link component={RouterLink} to={routeTo.incident(tk.correlationId)}>
                              {tk.correlationId}
                            </Link>
                            {` · ${tk.priority} · ${tk.state}`}
                          </>,
                        ])}
                      />
                    </Box>
                  )}
                  {data.itsm.error && <Alert severity="error">{data.itsm.error}</Alert>}
                  <TestResult result={results.itsm} />
                  <Box>{testButton('itsm', 'Test connection')}</Box>
                </Stack>
              </SectionCard>
            </Grid>
          </Grid>

          <SectionCard
            title={data.kafka.transport === 'kafka' ? 'Kafka topics (Event Hubs)' : 'Event topics (in-process bus)'}
            noPadding
            action={
              <Stack direction="row" spacing={1} alignItems="center">
                <StatusChip ok={data.kafka.ok} okLabel="Reachable" />
                {testButton('kafka', 'Check brokers')}
              </Stack>
            }
          >
            {(results.kafka || data.kafka.error) && (
              <Box sx={{ p: 2, pb: 0 }}>
                {data.kafka.error && (
                  <Alert severity="error" sx={{ mb: 1 }}>
                    {data.kafka.error}
                  </Alert>
                )}
                <TestResult result={results.kafka} />
              </Box>
            )}
            <DataTable
              caption="Kafka topics"
              rows={data.kafka.topics}
              columns={topicColumns}
              getRowId={(t) => t.name}
              pageSize={10}
              emptyTitle="No topics"
              emptyDescription="The broker returned no Zabbix-CNH topics."
            />
            <Typography variant="caption" color="text.secondary" component="p" sx={{ px: 2, py: 1.5, m: 0 }}>
              Messages are keyed by tenant ID. Lag over {UI.LAG_CRITICAL} messages raises a Warning in Zabbix.
              {data.kafka.brokers.length > 0 && ` Brokers: ${data.kafka.brokers.join(', ')}.`}
            </Typography>
          </SectionCard>
        </Stack>
      )}
    </>
  );
}
