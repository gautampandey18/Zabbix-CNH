import type { IncidentStatus } from './domain.js';

/**
 * Validation rules from docs/08-development/VALIDATION.md. Pure functions so the API enforces
 * exactly what the portal shows. Each returns field → message (empty = valid).
 */
export type FieldErrors = Record<string, string>;

const len = (s: unknown) => (typeof s === 'string' ? s.trim().length : 0);

export const LIMITS = {
  ackMessage: { min: 5, max: 2048 },
  comment: { min: 1, max: 1000 },
  resolutionNote: { min: 20, max: 2000 },
  reopenReason: { min: 10, max: 500 },
  rcaDetails: { max: 500, minWhenOther: 10 },
  search: { max: 100 },
  reopenWindowMs: 7 * 24 * 3600 * 1000,
} as const;

export function validateAck(body: { message?: unknown }): FieldErrors {
  const n = len(body.message);
  if (n === 0) return { message: 'A message is required.' };
  if (n < LIMITS.ackMessage.min) return { message: 'Enter at least 5 characters so the team knows what is happening.' };
  if (n > LIMITS.ackMessage.max) return { message: 'Maximum 2,048 characters.' };
  return {};
}

export function validateComment(body: { text?: unknown }): FieldErrors {
  const n = len(body.text);
  if (n < LIMITS.comment.min) return { text: 'Comment is empty.' };
  if (n > LIMITS.comment.max) return { text: 'Maximum 1,000 characters.' };
  return {};
}

/** Allowed status changes. "resolved" needs the resolve payload; reopen needs a reason. */
export const STATUS_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  open: ['investigating', 'mitigated', 'resolved'],
  investigating: ['mitigated', 'resolved'],
  mitigated: ['investigating', 'resolved'],
  resolved: ['open'],
};

export interface StatusChange {
  from: IncidentStatus;
  to: IncidentStatus;
  rootCauseId?: unknown;
  resolutionNote?: unknown;
  acceptActiveProblems?: unknown;
  activeProblemCount: number;
  reopenReason?: unknown;
  resolvedAt?: string;
  now?: number;
}

export function validateStatusChange(c: StatusChange): FieldErrors {
  const errs: FieldErrors = {};
  if (!STATUS_TRANSITIONS[c.from]?.includes(c.to)) {
    errs.status = `Cannot change status from ${c.from} to ${c.to}.`;
    return errs;
  }
  if (c.to === 'resolved') {
    if (typeof c.rootCauseId !== 'string' || !c.rootCauseId) errs.rootCauseId = 'Choose the confirmed cause.';
    const n = len(c.resolutionNote);
    if (n === 0) errs.resolutionNote = 'A resolution note is required.';
    else if (n < LIMITS.resolutionNote.min) errs.resolutionNote = 'Describe the fix in at least 20 characters.';
    else if (n > LIMITS.resolutionNote.max) errs.resolutionNote = 'Maximum 2,000 characters.';
    if (c.activeProblemCount > 0 && c.acceptActiveProblems !== true) {
      errs.acceptActiveProblems = `Confirm that ${c.activeProblemCount} problem(s) are still active.`;
    }
  }
  if (c.from === 'resolved' && c.to === 'open') {
    const resolvedAt = c.resolvedAt ? Date.parse(c.resolvedAt) : 0;
    if ((c.now ?? Date.now()) - resolvedAt > LIMITS.reopenWindowMs) {
      errs.status = 'Resolved more than 7 days ago – create a new incident instead.';
    }
    const n = len(c.reopenReason);
    if (n < LIMITS.reopenReason.min) errs.reopenReason = 'Enter at least 10 characters.';
    else if (n > LIMITS.reopenReason.max) errs.reopenReason = 'Maximum 500 characters.';
  }
  return errs;
}

export const RCA_REJECT_REASONS = ['Evidence is wrong', 'Symptom, not cause', 'Different component', 'Other'] as const;

export function validateRcaFeedback(body: {
  candidateId?: unknown;
  verdict?: unknown;
  reason?: unknown;
  details?: unknown;
}): FieldErrors {
  const errs: FieldErrors = {};
  if (typeof body.candidateId !== 'string' || !body.candidateId) errs.candidateId = 'candidateId is required.';
  if (body.verdict !== 'confirmed' && body.verdict !== 'rejected')
    errs.verdict = 'verdict must be confirmed or rejected.';
  if (body.verdict === 'rejected') {
    if (!RCA_REJECT_REASONS.includes(body.reason as (typeof RCA_REJECT_REASONS)[number]))
      errs.reason = 'Pick a reason so the model learns from it.';
    const n = len(body.details);
    if (body.reason === 'Other' && n < LIMITS.rcaDetails.minWhenOther)
      errs.details = 'Describe the reason in at least 10 characters.';
    if (n > LIMITS.rcaDetails.max) errs.details = 'Maximum 500 characters.';
  }
  return errs;
}

export function sanitizeSearch(q: unknown): string {
  return typeof q === 'string' ? q.trim().slice(0, LIMITS.search.max) : '';
}
