import { Alert, Stack, TextField, type TextFieldProps, Typography } from '@mui/material';
import type { ReactNode } from 'react';

/**
 * Text area with the portal's validation conventions:
 *  - error shown only after blur or submit (`touched`), never on first keystroke
 *  - character counter that turns amber near the limit
 *  - aria-invalid + aria-describedby come from MUI's TextField error/helperText
 */
export function CountedTextField({
  value,
  onChange,
  max,
  touched,
  error,
  hint,
  ...rest
}: Omit<TextFieldProps, 'onChange' | 'error'> & {
  value: string;
  onChange: (v: string) => void;
  max: number;
  touched: boolean;
  error?: string;
  hint: string;
}) {
  const showError = touched && !!error;
  const near = value.length >= max * 0.93;
  return (
    <TextField
      {...rest}
      value={value}
      onChange={(e) => onChange(e.target.value.slice(0, max))}
      error={showError}
      inputProps={{ maxLength: max, ...rest.inputProps }}
      helperText={
        <Stack direction="row" justifyContent="space-between" component="span">
          <span>{showError ? error : hint}</span>
          <Typography
            component="span"
            variant="caption"
            sx={{ color: near ? 'warning.dark' : undefined, fontWeight: near ? 600 : 400 }}
          >
            {value.length.toLocaleString()} / {max.toLocaleString()}
          </Typography>
        </Stack>
      }
      FormHelperTextProps={{ component: 'div' } as never}
    />
  );
}

/** Error summary listing every invalid field (shown after a failed submit). */
export function ErrorSummary({ errors, labels }: { errors: Record<string, string>; labels: Record<string, string> }) {
  const keys = Object.keys(errors);
  if (!keys.length) return null;
  return (
    <Alert severity="error" role="alert">
      <strong>
        Fix {keys.length} field{keys.length > 1 ? 's' : ''} to continue:
      </strong>{' '}
      {keys.map((k) => labels[k] ?? k).join(' · ')}
    </Alert>
  );
}

export function ServerError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <Alert severity="error" role="alert">
      {children}
    </Alert>
  );
}
