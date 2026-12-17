import { Box, CircularProgress, Skeleton, Stack, Typography } from '@mui/material';

export function FullPageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <Box role="status" aria-live="polite" sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
      <Stack alignItems="center" spacing={2}>
        <CircularProgress />
        <Typography color="text.secondary">{label}</Typography>
      </Stack>
    </Box>
  );
}

/** Skeleton block that roughly matches the content it replaces. */
export function SectionLoader({ rows = 4, height = 28 }: { rows?: number; height?: number }) {
  return (
    <Stack spacing={1} role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} variant="rounded" height={height} />
      ))}
    </Stack>
  );
}
