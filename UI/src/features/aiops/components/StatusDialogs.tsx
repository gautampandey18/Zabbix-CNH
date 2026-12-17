import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  FormHelperText,
  MenuItem,
  Stack,
  TextField,
} from '@mui/material';
import { LIMITS, validateStatusChange } from '@zabbix-cnh/contracts';
import { useAppDispatch } from '@/store/hooks';
import { toastShown } from '@/store/uiSlice';
import { errorMessage, fieldErrorsOf, isConflict } from '@/services/api/baseQuery';
import { CountedTextField, ErrorSummary, ServerError } from '@/design-system/FormFields';
import type { IncidentDetail } from '@/types/domain';
import { useGetRootCauseQuery, useUpdateIncidentMutation } from '@/features/aiops/api/aiopsApi';

const LABELS = {
  rootCauseId: 'Root cause',
  resolutionNote: 'Resolution note',
  acceptActiveProblems: 'Active problems',
  reopenReason: 'Reason',
  status: 'Status',
};

/** Resolve: root cause + 20-char note required; explicit confirmation if problems are still active. */
export function ResolveDialog({
  incident,
  open,
  onClose,
  canReadRca,
}: {
  incident: IncidentDetail;
  open: boolean;
  onClose: () => void;
  canReadRca: boolean;
}) {
  const dispatch = useAppDispatch();
  const { data: rca } = useGetRootCauseQuery(incident.id, { skip: !open || !canReadRca });
  const [update, { isLoading }] = useUpdateIncidentMutation();
  const [rootCauseId, setRootCauseId] = useState('');
  const [note, setNote] = useState('');
  const [accept, setAccept] = useState(false);
  const [touched, setTouched] = useState(false);
  const [server, setServer] = useState<{ msg: string; fields: Record<string, string> }>({ msg: '', fields: {} });

  useEffect(() => {
    if (!open) return;
    setRootCauseId('');
    setNote('');
    setAccept(false);
    setTouched(false);
    setServer({ msg: '', fields: {} });
  }, [open]);

  const active = incident.activeProblemCount;
  const local = validateStatusChange({
    from: incident.status,
    to: 'resolved',
    rootCauseId,
    resolutionNote: note,
    acceptActiveProblems: accept,
    activeProblemCount: active,
  });
  const errors = { ...local, ...server.fields };
  const valid = Object.keys(local).length === 0;

  const submit = async () => {
    setTouched(true);
    if (!valid) {
      document.getElementById(`resolve-${Object.keys(local)[0]}`)?.focus();
      return;
    }
    try {
      await update({
        id: incident.id,
        version: incident.version,
        status: 'resolved',
        rootCauseId,
        resolutionNote: note.trim(),
        acceptActiveProblems: accept,
      }).unwrap();
      dispatch(toastShown('success', `${incident.id} resolved`));
      onClose();
    } catch (e) {
      setServer({
        msg: isConflict(e) ? errorMessage(e) : `Not resolved. ${errorMessage(e)} Your answers are kept.`,
        fields: fieldErrorsOf(e),
      });
    }
  };

  return (
    <Dialog open={open} onClose={isLoading ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Resolve {incident.id}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          {touched && <ErrorSummary errors={errors} labels={LABELS} />}
          <ServerError>{server.msg}</ServerError>
          {active > 0 && (
            <Alert severity="warning">
              <strong>
                {active} correlated problem{active > 1 ? 's are' : ' is'} still active in Zabbix.
              </strong>{' '}
              If you resolve now, new alerts on these hosts open a new incident.
            </Alert>
          )}
          <TextField
            select
            required
            id="resolve-rootCauseId"
            label="Confirmed root cause"
            value={rootCauseId}
            onChange={(e) => setRootCauseId(e.target.value)}
            error={touched && !!errors.rootCauseId}
            helperText={touched && errors.rootCauseId ? errors.rootCauseId : 'This trains the RCA model.'}
          >
            {(rca?.candidates ?? []).map((c, i) => (
              <MenuItem key={c.id} value={c.id}>
                #{i + 1} {c.entity} ({Math.round(c.confidence * 100)}%)
              </MenuItem>
            ))}
            <MenuItem value="other">Other (describe below)</MenuItem>
          </TextField>
          <CountedTextField
            id="resolve-resolutionNote"
            required
            multiline
            minRows={3}
            label="Resolution note"
            value={note}
            onChange={setNote}
            onBlur={() => note && setTouched(true)}
            max={LIMITS.resolutionNote.max}
            touched={touched}
            error={errors.resolutionNote}
            hint="20–2,000 characters"
          />
          {active > 0 && (
            <div>
              <FormControlLabel
                control={
                  <Checkbox
                    id="resolve-acceptActiveProblems"
                    checked={accept}
                    onChange={(e) => setAccept(e.target.checked)}
                  />
                }
                label={`I understand ${active} problem${active > 1 ? 's are' : ' is'} still active`}
              />
              {touched && errors.acceptActiveProblems && (
                <FormHelperText error>{errors.acceptActiveProblems}</FormHelperText>
              )}
            </div>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={isLoading}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={submit}
          disabled={isLoading}
          startIcon={isLoading ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
          {isLoading ? 'Resolving…' : active > 0 ? 'Resolve anyway' : 'Resolve incident'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Reopen: only within 7 days of resolving, reason 10–500 chars. */
export function ReopenDialog({
  incident,
  open,
  onClose,
}: {
  incident: IncidentDetail;
  open: boolean;
  onClose: () => void;
}) {
  const dispatch = useAppDispatch();
  const [update, { isLoading }] = useUpdateIncidentMutation();
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const [server, setServer] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setTouched(false);
      setServer('');
    }
  }, [open]);

  const errors = validateStatusChange({
    from: 'resolved',
    to: 'open',
    activeProblemCount: 0,
    reopenReason: reason,
    resolvedAt: incident.resolvedAt,
  });
  const submit = async () => {
    setTouched(true);
    if (Object.keys(errors).length) return;
    try {
      await update({
        id: incident.id,
        version: incident.version,
        status: 'open',
        reopenReason: reason.trim(),
      }).unwrap();
      dispatch(toastShown('success', `${incident.id} reopened`));
      onClose();
    } catch (e) {
      setServer(errorMessage(e));
    }
  };

  return (
    <Dialog open={open} onClose={isLoading ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Reopen {incident.id}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <ServerError>{server || (touched ? errors.status : '')}</ServerError>
          <CountedTextField
            autoFocus
            required
            multiline
            minRows={3}
            label="Reason for reopening"
            value={reason}
            onChange={setReason}
            onBlur={() => reason && setTouched(true)}
            max={LIMITS.reopenReason.max}
            touched={touched}
            error={errors.reopenReason}
            hint="10–500 characters"
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={isLoading}>
          Cancel
        </Button>
        <Button variant="contained" onClick={submit} disabled={isLoading}>
          Reopen incident
        </Button>
      </DialogActions>
    </Dialog>
  );
}
