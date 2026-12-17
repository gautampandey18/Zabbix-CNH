import { useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Chip,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ThumbUpAltOutlinedIcon from '@mui/icons-material/ThumbUpAltOutlined';
import ThumbDownAltOutlinedIcon from '@mui/icons-material/ThumbDownAltOutlined';
import { LIMITS, RCA_REJECT_REASONS, validateRcaFeedback } from '@zabbix-cnh/contracts';
import { Can } from '@/auth/Can';
import { errorMessage } from '@/services/api/baseQuery';
import { useAppDispatch } from '@/store/hooks';
import { toastShown } from '@/store/uiSlice';
import { ConfidenceBar, EmptyState, ErrorState, SectionLoader } from '@/design-system';
import { CountedTextField } from '@/design-system/FormFields';
import { formatDateTime } from '@/utils/format';
import { useGetRootCauseQuery, useSendRcaFeedbackMutation } from '@/features/aiops/api/aiopsApi';

function RejectForm({
  onSubmit,
  onCancel,
  busy,
}: {
  onSubmit: (reason: string, details: string) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [touched, setTouched] = useState(false);
  const errors = validateRcaFeedback({ candidateId: 'x', verdict: 'rejected', reason, details });
  const submit = () => {
    setTouched(true);
    if (!Object.keys(errors).length) onSubmit(reason, details.trim());
  };
  return (
    <Stack
      spacing={1.5}
      sx={{ p: 2, mt: 2, border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'action.hover' }}
    >
      <TextField
        select
        required
        size="small"
        label="Why is this not the cause?"
        value={reason}
        sx={{ maxWidth: 420 }}
        onChange={(e) => {
          setReason(e.target.value);
          setTouched(true);
        }}
        error={touched && !!errors.reason}
        helperText={touched && errors.reason ? errors.reason : 'Why is the model wrong here?'}
      >
        {RCA_REJECT_REASONS.map((r) => (
          <MenuItem key={r} value={r}>
            {r}
          </MenuItem>
        ))}
      </TextField>
      <CountedTextField
        multiline
        minRows={2}
        label="Details"
        value={details}
        onChange={setDetails}
        sx={{ maxWidth: 600 }}
        onBlur={() => details && setTouched(true)}
        max={LIMITS.rcaDetails.max}
        touched={touched}
        error={errors.details}
        hint={reason === 'Other' ? 'Required for “Other”' : 'Optional'}
      />
      <Stack direction="row" spacing={1}>
        <Button variant="contained" onClick={submit} disabled={busy}>
          Send feedback
        </Button>
        <Button onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </Stack>
    </Stack>
  );
}

export function RootCausePanel({ incidentId }: { incidentId: string }) {
  const dispatch = useAppDispatch();
  const { data, error, isLoading, refetch } = useGetRootCauseQuery(incidentId);
  const [sendFeedback, { isLoading: sending }] = useSendRcaFeedbackMutation();
  const [verdicts, setVerdicts] = useState<Record<string, 'confirmed' | 'rejected'>>({});
  const [rejecting, setRejecting] = useState<string | null>(null);

  const feedback = async (
    candidateId: string,
    verdict: 'confirmed' | 'rejected',
    reason?: string,
    details?: string,
  ) => {
    try {
      await sendFeedback({ incidentId, candidateId, verdict, reason, details }).unwrap();
      setVerdicts((v) => ({ ...v, [candidateId]: verdict }));
      setRejecting(null);
      dispatch(toastShown('success', verdict === 'confirmed' ? 'Root cause confirmed – thanks!' : 'Feedback recorded'));
    } catch (e) {
      dispatch(toastShown('error', `Feedback not sent. ${errorMessage(e)}`));
    }
  };

  if (isLoading) return <SectionLoader rows={5} height={48} />;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={refetch} />;
  if (!data || data.candidates.length === 0) {
    return (
      <EmptyState
        title="No root-cause hypotheses yet"
        description="Analysis runs once enough correlated signals are available."
      />
    );
  }

  return (
    <Box>
      <Alert severity="info" sx={{ mb: 2 }}>
        AI-generated {formatDateTime(data.generatedAt)} · model {data.modelVersion} · verify before acting. Updates live
        as new alerts arrive.
      </Alert>
      {data.candidates.map((c, idx) => (
        <Accordion key={c.id} defaultExpanded={idx === 0} disableGutters>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={2}
              alignItems={{ md: 'center' }}
              sx={{ width: '100%', pr: 1 }}
            >
              <Chip size="small" label={`#${idx + 1}`} color={idx === 0 ? 'primary' : 'default'} />
              <Box sx={{ flex: 1 }}>
                <Typography fontWeight={600}>{c.entity}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {c.hypothesis}
                </Typography>
              </Box>
              <Chip size="small" variant="outlined" label={c.entityKind} />
              {verdicts[c.id] && (
                <Chip
                  size="small"
                  color={verdicts[c.id] === 'confirmed' ? 'success' : 'default'}
                  label={verdicts[c.id] === 'confirmed' ? 'Confirmed' : 'Rejected'}
                />
              )}
              <ConfidenceBar value={c.confidence} />
            </Stack>
          </AccordionSummary>
          <AccordionDetails>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={3}>
              <Box sx={{ flex: 1 }}>
                <Typography variant="h3" component="h4" gutterBottom>
                  Evidence
                </Typography>
                <List dense disablePadding>
                  {c.evidence.map((e) => (
                    <ListItem key={e} disableGutters>
                      <ListItemText primary={`• ${e}`} />
                    </ListItem>
                  ))}
                </List>
              </Box>
              <Box sx={{ flex: 1 }}>
                <Typography variant="h3" component="h4" gutterBottom>
                  Suggested actions
                </Typography>
                <List dense disablePadding>
                  {c.suggestedActions.map((a) => (
                    <ListItem key={a} disableGutters>
                      <ListItemText primary={`→ ${a}`} />
                    </ListItem>
                  ))}
                </List>
              </Box>
            </Stack>
            <Can perform="rca:feedback">
              {!verdicts[c.id] && rejecting !== c.id && (
                <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<ThumbUpAltOutlinedIcon />}
                    disabled={sending}
                    onClick={() => feedback(c.id, 'confirmed')}
                  >
                    Confirm root cause
                  </Button>
                  <Button
                    size="small"
                    startIcon={<ThumbDownAltOutlinedIcon />}
                    disabled={sending}
                    onClick={() => setRejecting(c.id)}
                  >
                    Not the cause…
                  </Button>
                </Stack>
              )}
              {rejecting === c.id && (
                <RejectForm
                  busy={sending}
                  onCancel={() => setRejecting(null)}
                  onSubmit={(reason, details) => feedback(c.id, 'rejected', reason, details || undefined)}
                />
              )}
            </Can>
          </AccordionDetails>
        </Accordion>
      ))}
    </Box>
  );
}
