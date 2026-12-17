import { useMemo } from 'react';
import { FormControlLabel, MenuItem, Stack, Switch, TextField } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { PageHeader, SectionCard } from '@/design-system';
import { type Severity } from '@/types/domain';
import { ALL_SEVERITIES, severityLabel } from '@/utils/format';
import { LiveProblemsTable } from '@/features/monitoring/components/LiveProblemsTable';
import { useGetProblemsQuery } from '@/features/monitoring/api/monitoringApi';
import type { ProblemFilter } from '@/features/monitoring/api/monitoringApi';
import { DEFAULT_FILTERS, ROUTES } from '@/constants';

/** Filters live in the URL so views are shareable / bookmarkable. */
export default function ProblemsPage() {
  const [params, setParams] = useSearchParams();
  const minSeverity = Number(params.get('minSeverity') ?? DEFAULT_FILTERS.PROBLEMS_MIN_SEVERITY) as Severity;
  const unacknowledgedOnly = params.get('unack') === '1';

  const filter = useMemo<ProblemFilter>(() => ({ minSeverity, unacknowledgedOnly }), [minSeverity, unacknowledgedOnly]);
  // Same query (and cache entry) as the table below – used for the count in the title.
  const { data } = useGetProblemsQuery(filter);

  const update = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader
        title="Problems"
        subtitle="Live Zabbix problems – updates stream in over WebSocket"
        breadcrumbs={[{ label: 'Monitoring', to: ROUTES.MONITORING }, { label: 'Problems' }]}
      />
      <SectionCard
        title={`Active problems${data ? ` (${data.length})` : ''}`}
        noPadding
        action={
          <Stack direction="row" spacing={2} alignItems="center" useFlexGap flexWrap="wrap">
            <TextField
              select
              size="small"
              label="Min severity"
              value={minSeverity}
              sx={{ minWidth: 160 }}
              onChange={(e) => update('minSeverity', e.target.value)}
            >
              {ALL_SEVERITIES.map((s) => (
                <MenuItem key={s} value={s}>
                  {severityLabel[s]}
                </MenuItem>
              ))}
            </TextField>
            <FormControlLabel
              control={
                <Switch checked={unacknowledgedOnly} onChange={(e) => update('unack', e.target.checked ? '1' : null)} />
              }
              label="Unacknowledged only"
            />
          </Stack>
        }
      >
        <LiveProblemsTable filter={filter} />
      </SectionCard>
    </>
  );
}
