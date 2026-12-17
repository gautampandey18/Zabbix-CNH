import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import LoginIcon from '@mui/icons-material/Login';
import { env } from '@/config/env';
import { BrandMark } from '@/layout/BrandMark';

/** Shown whenever there is no session: first visit, after sign-out, or when sign-in failed. */
export function SignInPage({ error, onSignIn }: { error?: string; onSignIn: () => void }) {
  const mock = env.authMode === 'mock';
  return (
    <Box
      component="main"
      sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2, bgcolor: 'background.default' }}
    >
      <Paper variant="outlined" sx={{ width: '100%', maxWidth: 420, p: { xs: 3, sm: 4 } }}>
        <Stack spacing={3}>
          <BrandMark large />
          <div>
            <Typography variant="h1" component="h1" gutterBottom>
              {error ? 'We couldn’t sign you in' : `Sign in to ${env.appName}`}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Monitoring and AIOps for CNH Zabbix support. Use your company account; access to each tenant is managed by
              your tenant admin.
            </Typography>
          </div>
          {error && <Alert severity="error">{error}</Alert>}
          <Button size="large" variant="contained" startIcon={<LoginIcon />} onClick={onSignIn}>
            {error ? 'Try again' : mock ? 'Sign in (local mock user)' : 'Sign in with Microsoft'}
          </Button>
          {mock && (
            <Typography variant="caption" color="text.secondary">
              Local runtime: signs in as “Dev User” (Engineer in Agriculture Plants, Viewer in Construction IT, Operator
              in Dealer Network). Real Entra ID sign-in is used in QA, UAT and Production.
            </Typography>
          )}
        </Stack>
      </Paper>
    </Box>
  );
}
