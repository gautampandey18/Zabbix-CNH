import { Alert, Snackbar } from '@mui/material';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { toastDismissed } from '@/store/uiSlice';
import { UI } from '@/constants';

/** Renders the oldest queued toast; dispatch `toastShown(severity, msg)` from anywhere. */
export function ToastHost() {
  const dispatch = useAppDispatch();
  const toast = useAppSelector((s) => s.ui.toasts[0]);
  if (!toast) return null;
  const close = () => dispatch(toastDismissed(toast.id));
  return (
    <Snackbar
      key={toast.id}
      open
      autoHideDuration={UI.TOAST_AUTO_HIDE_MS}
      onClose={close}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
    >
      <Alert onClose={close} severity={toast.severity} variant="filled" sx={{ width: '100%' }}>
        {toast.message}
      </Alert>
    </Snackbar>
  );
}
