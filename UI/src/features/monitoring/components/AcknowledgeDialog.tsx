import { useEffect, useState } from 'react';
import {
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  Typography,
} from '@mui/material';
import { LIMITS, validateAck } from '@zabbix-cnh/contracts';
import { useAppDispatch } from '@/store/hooks';
import { toastShown } from '@/store/uiSlice';
import { errorMessage, fieldErrorsOf, isConflict } from '@/services/api/baseQuery';
import { CountedTextField, ServerError } from '@/design-system/FormFields';
import { SeverityChip } from '@/design-system/SeverityChip';
import type { Problem } from '@/types/domain';
import { useAcknowledgeProblemMutation } from '@/features/monitoring/api/monitoringApi';

export function AcknowledgeDialog({ problem, onClose }: { problem: Problem | null; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const [message, setMessage] = useState('');
  const [close, setClose] = useState(false);
  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState('');
  const [ack, { isLoading }] = useAcknowledgeProblemMutation();

  useEffect(() => {
    setMessage('');
    setClose(false);
    setTouched(false);
    setServerError('');
  }, [problem]);

  const errors = validateAck({ message });
  const valid = Object.keys(errors).length === 0;

  const submit = async () => {
    setTouched(true);
    if (!problem || !valid) return;
    setServerError('');
    try {
      await ack({ id: problem.id, message: message.trim(), close }).unwrap();
      dispatch(toastShown('success', `Acknowledged “${problem.name}”`));
      onClose();
    } catch (e) {
      if (isConflict(e)) {
        dispatch(toastShown('info', 'Someone else already acknowledged this problem.'));
        onClose();
        return;
      }
      setServerError(
        fieldErrorsOf(e).message ?? `Could not acknowledge. ${errorMessage(e)} Your message is kept – try again.`,
      );
    }
  };

  return (
    <Dialog open={!!problem} onClose={isLoading ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Acknowledge problem</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            {problem && <SeverityChip severity={problem.severity} />}
            <Typography variant="body2">
              {problem?.hostName} — {problem?.name}
            </Typography>
          </Stack>
          <ServerError>{serverError}</ServerError>
          <CountedTextField
            autoFocus
            fullWidth
            multiline
            minRows={3}
            required
            label="Message to Zabbix"
            placeholder="What are you doing about it?"
            value={message}
            onChange={setMessage}
            onBlur={() => message && setTouched(true)}
            max={LIMITS.ackMessage.max}
            touched={touched}
            error={errors.message}
            hint="5–2,048 characters"
            disabled={isLoading}
          />
          <FormControlLabel
            control={<Checkbox checked={close} onChange={(e) => setClose(e.target.checked)} disabled={isLoading} />}
            label="Also close the problem in Zabbix (if the trigger allows manual close)"
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={isLoading}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={submit}
          disabled={isLoading || !valid}
          startIcon={isLoading ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
          {isLoading ? 'Acknowledging…' : serverError ? 'Try again' : 'Acknowledge'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
