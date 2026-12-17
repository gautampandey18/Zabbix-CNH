import { Box, Chip, Tooltip } from '@mui/material';
import { useAppSelector } from '@/store/hooks';
import type { RealtimeStatus } from '@/store/uiSlice';

const MAP: Record<RealtimeStatus, { label: string; color: 'success' | 'warning' | 'default' | 'error' }> = {
  idle: { label: 'Offline', color: 'default' },
  connecting: { label: 'Connecting', color: 'warning' },
  open: { label: 'Live', color: 'success' },
  reconnecting: { label: 'Reconnecting', color: 'warning' },
  closed: { label: 'Disconnected', color: 'error' },
};

/** Live-stream status. `compact` shows only the coloured dot (phone header); the label stays readable to screen readers. */
export function ConnectionIndicator({ compact = false }: { compact?: boolean }) {
  const status = useAppSelector((s) => s.ui.realtimeStatus);
  const { label, color } = MAP[status];
  const dot = (
    <Box
      component="span"
      sx={{
        width: 8,
        height: 8,
        borderRadius: '50%',
        display: 'inline-block',
        bgcolor: color === 'default' ? 'grey.500' : `${color}.main`,
      }}
    />
  );
  return (
    <Tooltip title={`Real-time event stream: ${label}`}>
      <Chip
        size="small"
        variant="outlined"
        color={color}
        aria-live="polite"
        aria-label={`Live stream ${label}`}
        icon={dot}
        label={compact ? undefined : label}
        sx={
          compact
            ? { '& .MuiChip-label': { display: 'none' }, '& .MuiChip-icon': { m: '0 6px' } }
            : { '& .MuiChip-icon': { ml: 1 } }
        }
      />
    </Tooltip>
  );
}
