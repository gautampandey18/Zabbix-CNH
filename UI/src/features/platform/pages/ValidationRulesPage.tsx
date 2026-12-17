import {
  Chip,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import {
  LIMITS,
  RCA_REJECT_REASONS,
  ROLE_PERMISSIONS,
  STATUS_TRANSITIONS,
  validateAck,
  validateComment,
  validateRcaFeedback,
  validateStatusChange,
  type IncidentStatus,
  type Role,
} from '@zabbix-cnh/contracts';
import { PageHeader, SectionCard } from '@/design-system';

/*
 * Every rule and message comes straight from @zabbix-cnh/contracts – the same functions the forms and the API run –
 * so this page can never drift from the real behaviour.
 */
const long = (n: number) => 'x'.repeat(n);
const resolveErrs = validateStatusChange({
  from: 'investigating',
  to: 'resolved',
  activeProblemCount: 2,
  resolutionNote: 'short',
});
const resolveEmpty = validateStatusChange({ from: 'investigating', to: 'resolved', activeProblemCount: 0 });
const reopenErrs = validateStatusChange({
  from: 'resolved',
  to: 'open',
  activeProblemCount: 0,
  resolvedAt: new Date(0).toISOString(),
  reopenReason: 'no',
});

const RULES: Array<{ form: string; field: string; rule: string; message: string }> = [
  { form: 'Acknowledge problem', field: 'Message', rule: 'Required', message: validateAck({ message: '' }).message },
  {
    form: 'Acknowledge problem',
    field: 'Message',
    rule: `At least ${LIMITS.ackMessage.min} characters`,
    message: validateAck({ message: 'ok' }).message,
  },
  {
    form: 'Acknowledge problem',
    field: 'Message',
    rule: `At most ${LIMITS.ackMessage.max.toLocaleString()} characters`,
    message: validateAck({ message: long(LIMITS.ackMessage.max + 1) }).message,
  },
  { form: 'Incident comment', field: 'Comment', rule: 'Required', message: validateComment({ text: '' }).text },
  {
    form: 'Incident comment',
    field: 'Comment',
    rule: `At most ${LIMITS.comment.max.toLocaleString()} characters`,
    message: validateComment({ text: long(LIMITS.comment.max + 1) }).text,
  },
  { form: 'Resolve incident', field: 'Root cause', rule: 'Required', message: resolveEmpty.rootCauseId },
  { form: 'Resolve incident', field: 'Resolution note', rule: 'Required', message: resolveEmpty.resolutionNote },
  {
    form: 'Resolve incident',
    field: 'Resolution note',
    rule: `${LIMITS.resolutionNote.min}–${LIMITS.resolutionNote.max.toLocaleString()} characters`,
    message: resolveErrs.resolutionNote,
  },
  {
    form: 'Resolve incident',
    field: 'Active problems',
    rule: 'Confirm when problems are still active',
    message: resolveErrs.acceptActiveProblems,
  },
  { form: 'Reopen incident', field: 'Status', rule: 'Only within 7 days of resolving', message: reopenErrs.status },
  {
    form: 'Reopen incident',
    field: 'Reason',
    rule: `${LIMITS.reopenReason.min}–${LIMITS.reopenReason.max} characters`,
    message: reopenErrs.reopenReason,
  },
  {
    form: 'Reject root cause',
    field: 'Reason',
    rule: `One of: ${RCA_REJECT_REASONS.join(', ')}`,
    message: validateRcaFeedback({ candidateId: 'c', verdict: 'rejected' }).reason,
  },
  {
    form: 'Reject root cause',
    field: 'Details',
    rule: `Required for “Other”: ${LIMITS.rcaDetails.minWhenOther}–${LIMITS.rcaDetails.max} characters`,
    message: validateRcaFeedback({ candidateId: 'c', verdict: 'rejected', reason: 'Other', details: 'no' }).details,
  },
  {
    form: 'Search',
    field: 'Query',
    rule: `Trimmed, at most ${LIMITS.search.max} characters; results from 2 characters`,
    message: 'Longer text is cut off silently.',
  },
  {
    form: 'Change status',
    field: 'Status',
    rule: 'Only allowed transitions (table below)',
    message: validateStatusChange({ from: 'open', to: 'open', activeProblemCount: 0 }).status,
  },
];

const STATUSES = Object.keys(STATUS_TRANSITIONS) as IncidentStatus[];
const ROLES = Object.keys(ROLE_PERMISSIONS) as Role[];
const label = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export default function ValidationRulesPage() {
  return (
    <>
      <PageHeader
        title="Validation rules"
        subtitle="Every field rule and the exact message users see – enforced in the forms and again by the API"
        breadcrumbs={[{ label: 'Reference' }, { label: 'Validation rules' }]}
      />
      <Stack spacing={2}>
        <SectionCard title="Field rules" noPadding>
          <TableContainer>
            <Table size="small">
              <caption style={{ position: 'absolute', left: -10000 }}>Field validation rules</caption>
              <TableHead>
                <TableRow>
                  <TableCell>Form</TableCell>
                  <TableCell>Field</TableCell>
                  <TableCell>Rule</TableCell>
                  <TableCell>Message shown</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {RULES.map((r) => (
                  <TableRow key={`${r.form}-${r.field}-${r.rule}`}>
                    <TableCell sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{r.form}</TableCell>
                    <TableCell>{r.field}</TableCell>
                    <TableCell>{r.rule}</TableCell>
                    <TableCell sx={{ color: 'error.main' }}>{r.message}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </SectionCard>

        <SectionCard title="Incident status transitions">
          <Stack spacing={1}>
            {STATUSES.map((s) => (
              <Stack key={s} direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                <Chip label={label(s)} sx={{ fontWeight: 600, minWidth: 120 }} />
                <Typography color="text.secondary" aria-hidden>
                  →
                </Typography>
                {STATUS_TRANSITIONS[s].map((t) => (
                  <Chip key={t} variant="outlined" label={label(t)} />
                ))}
              </Stack>
            ))}
          </Stack>
        </SectionCard>

        <SectionCard title="What each role can do" noPadding>
          <TableContainer>
            <Table size="small">
              <caption style={{ position: 'absolute', left: -10000 }}>Permissions per role</caption>
              <TableHead>
                <TableRow>
                  <TableCell>Role</TableCell>
                  <TableCell>Permissions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {ROLES.map((r) => (
                  <TableRow key={r}>
                    <TableCell sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{label(r)}</TableCell>
                    <TableCell>
                      <Stack direction="row" flexWrap="wrap" useFlexGap gap={0.5}>
                        {ROLE_PERMISSIONS[r].map((p) => (
                          <Chip key={p} size="small" variant="outlined" label={p} />
                        ))}
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </SectionCard>
      </Stack>
    </>
  );
}
