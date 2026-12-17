import { validateAck, validateRcaFeedback, validateStatusChange } from '../src/validation.js';
import { hasPermission } from '../src/permissions.js';

test('ack message: required, min 5, max 2048', () => {
  expect(validateAck({ message: '  ' })).toEqual({ message: 'A message is required.' });
  expect(validateAck({ message: 'ok' }).message).toBeTruthy();
  expect(validateAck({ message: 'Investigating now' })).toEqual({});
  expect(validateAck({ message: 'x'.repeat(2049) }).message).toBeTruthy();
});

test('resolve needs root cause, 20-char note and active-problem confirmation', () => {
  const e = validateStatusChange({
    from: 'investigating',
    to: 'resolved',
    activeProblemCount: 2,
    resolutionNote: 'fixed',
  });
  expect(Object.keys(e).sort()).toEqual(['acceptActiveProblems', 'resolutionNote', 'rootCauseId']);
  const ok = validateStatusChange({
    from: 'investigating',
    to: 'resolved',
    activeProblemCount: 2,
    rootCauseId: 'c1',
    resolutionNote: 'Index job moved to the 02:00 window.',
    acceptActiveProblems: true,
  });
  expect(ok).toEqual({});
});

test('illegal transition and reopen window', () => {
  expect(validateStatusChange({ from: 'mitigated', to: 'open', activeProblemCount: 0 }).status).toBeTruthy();
  const old = validateStatusChange({
    from: 'resolved',
    to: 'open',
    activeProblemCount: 0,
    reopenReason: 'Problem came back after deploy',
    resolvedAt: new Date(Date.now() - 8 * 86400000).toISOString(),
  });
  expect(old.status).toMatch(/7 days/);
});

test('rca reject requires a reason; Other requires details', () => {
  expect(validateRcaFeedback({ candidateId: 'c1', verdict: 'rejected' }).reason).toBeTruthy();
  expect(
    validateRcaFeedback({ candidateId: 'c1', verdict: 'rejected', reason: 'Other', details: 'no' }).details,
  ).toBeTruthy();
  expect(validateRcaFeedback({ candidateId: 'c1', verdict: 'confirmed' })).toEqual({});
});

test('permissions', () => {
  expect(hasPermission(['viewer'], 'problems:ack')).toBe(false);
  expect(hasPermission(['operator'], 'problems:ack')).toBe(true);
  expect(hasPermission(['operator'], 'rca:read')).toBe(false);
});
