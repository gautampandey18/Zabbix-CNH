import { Card, CardActionArea, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';

export type KpiTone = 'neutral' | 'good' | 'warning' | 'critical';

const toneColor: Record<KpiTone, string> = {
  neutral: 'text.primary',
  good: 'success.main',
  warning: 'warning.main',
  critical: 'error.main',
};

export interface KpiCardProps {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: KpiTone;
  icon?: ReactNode;
  loading?: boolean;
  onClick?: () => void;
}

export function KpiCard({ label, value, hint, tone = 'neutral', icon, loading, onClick }: KpiCardProps) {
  const body = (
    <CardContent>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
        <Typography variant="body2" color="text.secondary" component="h3">
          {label}
        </Typography>
        {icon}
      </Stack>
      {loading ? (
        <Skeleton width="50%" height={40} />
      ) : (
        <Typography variant="h4" component="div" fontWeight={600} color={toneColor[tone]} data-testid="kpi-value">
          {value}
        </Typography>
      )}
      {hint && (
        <Typography variant="caption" color="text.secondary">
          {hint}
        </Typography>
      )}
    </CardContent>
  );
  return (
    <Card sx={{ height: '100%' }}>{onClick ? <CardActionArea onClick={onClick}>{body}</CardActionArea> : body}</Card>
  );
}
