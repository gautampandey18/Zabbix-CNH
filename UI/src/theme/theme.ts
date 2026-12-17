import { createTheme, type PaletteMode, type ThemeOptions } from '@mui/material/styles';
import { Severity } from '@/types/domain';

/**
 * Design tokens. Brand colours are placeholders – swap them for the
 * client's approved palette in one place.
 */
export const tokens = {
  brand: { primary: '#1F4E8C', secondary: '#C8102E' },
  radius: 8,
  spacingUnit: 8,
  font: '"Inter", "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  /** Zabbix severity colours – colour-blind-safe and always paired with a label. */
  severity: {
    [Severity.NotClassified]: '#97AAB3',
    [Severity.Information]: '#7499FF',
    [Severity.Warning]: '#FFC859',
    [Severity.Average]: '#FFA059',
    [Severity.High]: '#E97659',
    [Severity.Disaster]: '#E45959',
  } as Record<Severity, string>,
  status: { up: '#2E7D32', down: '#C62828', unknown: '#757575', maintenance: '#6A1B9A' },
} as const;

export function buildTheme(mode: PaletteMode) {
  const options: ThemeOptions = {
    palette: {
      mode,
      primary: { main: tokens.brand.primary },
      secondary: { main: tokens.brand.secondary },
      background: mode === 'dark' ? { default: '#0F1720', paper: '#16212C' } : { default: '#F4F6F9', paper: '#FFFFFF' },
    },
    shape: { borderRadius: tokens.radius },
    typography: {
      fontFamily: tokens.font,
      h1: { fontSize: '1.5rem', fontWeight: 600 },
      h2: { fontSize: '1.25rem', fontWeight: 600 },
      h3: { fontSize: '1.05rem', fontWeight: 600 },
      button: { textTransform: 'none', fontWeight: 600 },
    },
    components: {
      MuiCard: { defaultProps: { variant: 'outlined' } },
      MuiPaper: { defaultProps: { elevation: 0 } },
      MuiTableCell: { styleOverrides: { head: { fontWeight: 600 } } },
      MuiButton: { defaultProps: { disableElevation: true } },
    },
  };
  return createTheme(options);
}
