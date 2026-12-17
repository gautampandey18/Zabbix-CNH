import { Box, Button, Stack, Typography } from '@mui/material';
import { useAppAuth } from '@/auth/AuthProvider';
import { env } from '@/config/env';
import { errorMessage } from '@/services/api/baseQuery';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectActiveRoles } from '@/store/tenantSlice';
import { failNextRequestSet, sessionExpiredSet, toastShown } from '@/store/uiSlice';
import { useDevSimulateMutation } from '@/features/platform/api/platformApi';

const roleLabel = (r: string) => r.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

/**
 * Developer tools in the side bar – local runtime only (VITE_DEV_TOOLS=true, `npm run dev`).
 * Lets you demo live events, reconnects, error states and session expiry without touching Zabbix.
 */
export function DevTools() {
  const dispatch = useAppDispatch();
  const auth = useAppAuth();
  const roles = useAppSelector(selectActiveRoles);
  const [simulate, { isLoading }] = useDevSimulateMutation();
  if (!env.devTools) return null;

  const run = async (action: 'raise-problem' | 'drop-realtime') => {
    try {
      const r = await simulate(action === 'raise-problem' ? { action, severity: 4 } : { action }).unwrap();
      dispatch(toastShown('info', r.message));
    } catch (e) {
      dispatch(toastShown('error', errorMessage(e)));
    }
  };

  const btn = {
    justifyContent: 'flex-start',
    color: '#DCE6F2',
    borderColor: 'rgba(220,230,242,.25)',
    fontWeight: 500,
    fontSize: 12.5,
    '&:hover': { borderColor: '#fff', bgcolor: 'rgba(255,255,255,.06)' },
  };
  return (
    <Box
      component="section"
      aria-label="Developer tools"
      sx={{
        m: 1.5,
        p: 1.5,
        borderRadius: 1.5,
        bgcolor: 'rgba(255,255,255,.05)',
        border: '1px solid rgba(255,255,255,.08)',
      }}
    >
      <Typography fontSize={11} fontWeight={700} letterSpacing=".06em" sx={{ color: '#fff', mb: 0.25 }}>
        DEVELOPER TOOLS
      </Typography>
      <Typography fontSize={11.5} sx={{ color: 'rgba(220,230,242,.75)', mb: 1 }}>
        Role here: <b style={{ color: '#fff' }}>{roles.map(roleLabel).join(', ') || '—'}</b>
      </Typography>
      <Stack spacing={0.75}>
        <Button size="small" variant="outlined" sx={btn} disabled={isLoading} onClick={() => run('raise-problem')}>
          Raise test problem
        </Button>
        <Button size="small" variant="outlined" sx={btn} disabled={isLoading} onClick={() => run('drop-realtime')}>
          Drop live connection
        </Button>
        <Button
          size="small"
          variant="outlined"
          sx={btn}
          onClick={() => {
            dispatch(failNextRequestSet(true));
            dispatch(toastShown('info', 'The next API call will fail with 503.'));
          }}
        >
          Make next API call fail
        </Button>
        <Button size="small" variant="outlined" sx={btn} onClick={() => dispatch(sessionExpiredSet(true))}>
          Expire session
        </Button>
        <Button size="small" variant="outlined" sx={btn} onClick={auth.signOut}>
          Show sign-in screen
        </Button>
      </Stack>
    </Box>
  );
}
