import { Chip, type ChipProps } from '@mui/material';
import { Severity } from '@/types/domain';
import { tokens } from '@/theme/theme';
import { severityLabel } from '@/utils/format';

type Props = { severity: Severity } & Omit<ChipProps, 'label' | 'color'>;

/** Zabbix severity badge – colour is always paired with text for accessibility. */
export function SeverityChip({ severity, size = 'small', sx, ...rest }: Props) {
  const darkText =
    severity === Severity.Warning || severity === Severity.Average || severity === Severity.NotClassified;
  return (
    <Chip
      {...rest}
      size={size}
      label={severityLabel[severity]}
      data-severity={severity}
      sx={[
        { bgcolor: tokens.severity[severity], color: darkText ? '#1B1B1B' : '#FFFFFF', fontWeight: 600 },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    />
  );
}
