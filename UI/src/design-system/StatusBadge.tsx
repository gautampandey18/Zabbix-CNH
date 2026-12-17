import { Box, Stack, Typography } from '@mui/material';
import type { HostStatus, IncidentStatus } from '@/types/domain';
import { tokens } from '@/theme/theme';

const incidentColor: Record<IncidentStatus, string> = {
  open: '#C62828',
  investigating: '#EF6C00',
  mitigated: '#1565C0',
  resolved: '#2E7D32',
};

const labels: Record<HostStatus | IncidentStatus, string> = {
  up: 'Up',
  down: 'Down',
  unknown: 'Unknown',
  maintenance: 'Maintenance',
  open: 'Open',
  investigating: 'Investigating',
  mitigated: 'Mitigated',
  resolved: 'Resolved',
};

export function StatusBadge({ status }: { status: HostStatus | IncidentStatus }) {
  const color = (tokens.status as Record<string, string>)[status] ?? incidentColor[status as IncidentStatus];
  return (
    <Stack direction="row" spacing={0.75} alignItems="center" component="span">
      <Box component="span" aria-hidden sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: color }} />
      <Typography variant="body2" component="span">
        {labels[status]}
      </Typography>
    </Stack>
  );
}
