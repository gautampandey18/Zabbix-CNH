import { useEffect } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { useAppAuth } from '@/auth/AuthProvider';
import { env } from '@/config/env';
import { tokenProvider } from '@/auth/tokenProvider';
import { api } from '@/services/api/api';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { sessionExpiredSet } from '@/store/uiSlice';
import { API_TAGS } from '@/constants';

/**
 * The API rejected the token (401) or silent renew failed. The page stays mounted underneath,
 * so anything typed in a form survives; signing in again returns to the same address.
 */
export function SessionExpiredDialog() {
  const dispatch = useAppDispatch();
  const auth = useAppAuth();
  const open = useAppSelector((s) => s.ui.sessionExpired);

  useEffect(() => tokenProvider.onUnauthorized(() => dispatch(sessionExpiredSet(true))), [dispatch]);

  const signInAgain = () => {
    if (env.authMode === 'oidc') {
      auth.signIn(); // redirect – the original path is restored after sign-in
      return;
    }
    dispatch(sessionExpiredSet(false));
    dispatch(api.util.invalidateTags([...API_TAGS]));
  };

  return (
    <Dialog open={open} aria-labelledby="session-expired-title" disableEscapeKeyDown maxWidth="xs" fullWidth>
      <DialogTitle id="session-expired-title">Your session has expired</DialogTitle>
      <DialogContent>
        <DialogContentText>
          For security you were signed out after a period of inactivity. Sign in again to continue – you will come back
          to this page, and anything you have typed is kept.
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={auth.signOut}>Sign out</Button>
        <Button variant="contained" onClick={signInAgain} autoFocus>
          Sign in again
        </Button>
      </DialogActions>
    </Dialog>
  );
}
