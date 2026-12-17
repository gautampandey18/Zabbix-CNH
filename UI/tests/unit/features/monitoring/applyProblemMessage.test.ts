import { problem } from '@tests/fixtures/problem.fixture';
import { applyProblemMessage } from '@/features/monitoring/api/monitoringApi';
import { Severity } from '@/types/domain';

describe('applyProblemMessage (live cache merge)', () => {
  it('prepends new problems', () => {
    const list = [problem({ id: 'a' })];
    applyProblemMessage(list, { type: 'problem.created', tenantId: 't', payload: problem({ id: 'b' }) });
    expect(list.map((p) => p.id)).toEqual(['b', 'a']);
  });

  it('updates an existing problem in place', () => {
    const list = [problem({ id: 'a', acknowledged: false })];
    applyProblemMessage(list, {
      type: 'problem.updated',
      tenantId: 't',
      payload: problem({ id: 'a', acknowledged: true }),
    });
    expect(list[0].acknowledged).toBe(true);
  });

  it('removes resolved problems', () => {
    const list = [problem({ id: 'a' }), problem({ id: 'b' })];
    applyProblemMessage(list, { type: 'problem.resolved', tenantId: 't', payload: { id: 'a', resolvedAt: '' } });
    expect(list.map((p) => p.id)).toEqual(['b']);
  });

  it('respects the active filter', () => {
    const list = [problem({ id: 'a', severity: Severity.High })];
    applyProblemMessage(
      list,
      { type: 'problem.created', tenantId: 't', payload: problem({ id: 'low', severity: Severity.Warning }) },
      { minSeverity: Severity.High },
    );
    expect(list).toHaveLength(1);
    // A problem that is acknowledged leaves an "unacknowledged only" view.
    applyProblemMessage(
      list,
      { type: 'problem.updated', tenantId: 't', payload: problem({ id: 'a', acknowledged: true }) },
      { unacknowledgedOnly: true },
    );
    expect(list).toHaveLength(0);
  });
});
