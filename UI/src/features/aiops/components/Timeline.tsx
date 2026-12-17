import { Box } from '@mui/material';
import type { TimelineEvent } from '@/types/domain';
import type { ReactNode } from 'react';

/* Lightweight vertical timeline (avoids pulling @mui/lab into the bundle). */

const DOT: Record<TimelineEvent['kind'], string> = {
  problem: '#E45959',
  status: '#1565C0',
  comment: '#757575',
  rca: '#6A1B9A',
};

export const Timeline = ({ children }: { children: ReactNode }) => (
  <Box component="ol" sx={{ listStyle: 'none', p: 0, m: 0 }}>
    {children}
  </Box>
);
export const TimelineItem = ({ children }: { children: ReactNode }) => (
  <Box component="li" sx={{ display: 'grid', gridTemplateColumns: '110px 20px 1fr', columnGap: 1.5, minHeight: 56 }}>
    {children}
  </Box>
);
export const TimelineOppositeContent = ({ children }: { children: ReactNode }) => (
  <Box sx={{ typography: 'caption', color: 'text.secondary', textAlign: 'right', pt: 0.25 }}>{children}</Box>
);
export const TimelineSeparator = ({ children }: { children: ReactNode }) => (
  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>{children}</Box>
);
export const TimelineDot = ({ kind }: { kind: TimelineEvent['kind'] }) => (
  <Box
    aria-label={kind}
    sx={{ width: 12, height: 12, mt: 0.5, borderRadius: '50%', bgcolor: DOT[kind], flexShrink: 0 }}
  />
);
export const TimelineConnector = () => <Box sx={{ width: 2, flex: 1, bgcolor: 'divider', my: 0.5 }} />;
export const TimelineContent = ({ children }: { children: ReactNode }) => <Box sx={{ pb: 2 }}>{children}</Box>;
