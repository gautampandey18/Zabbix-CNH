import { Box, LinearProgress, Stack, Typography } from '@mui/material';

/** 0..1 model confidence shown as a bar + percentage. */
export function ConfidenceBar({ value, label = 'Confidence' }: { value: number; label?: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  const color = pct >= 75 ? 'success' : pct >= 50 ? 'warning' : 'error';
  return (
    <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 140 }}>
      <Box sx={{ flex: 1 }}>
        <LinearProgress
          variant="determinate"
          value={pct}
          color={color}
          aria-label={`${label} ${pct}%`}
          sx={{ height: 8, borderRadius: 4 }}
        />
      </Box>
      <Typography variant="body2" sx={{ minWidth: 36, textAlign: 'right' }}>
        {pct}%
      </Typography>
    </Stack>
  );
}
