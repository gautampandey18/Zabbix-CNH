import { problem } from '@tests/fixtures/problem.fixture';
import { toNotification } from '@/services/realtime/RealtimeBridge';
import type { RealtimeMessage } from '@/types/domain';

describe('toNotification', () => {
  it('turns Average+ problems into bell items that open the host', () => {
    const n = toNotification({
      type: 'problem.created',
      tenantId: 't1',
      payload: problem({ severity: 4 }),
    } as RealtimeMessage);
    expect(n).toMatchObject({ kind: 'problem', severity: 4, target: { type: 'host', id: 'h1' } });
    expect(n?.title).toMatch(/^High: /);
  });

  it('ignores low-severity problems and updates', () => {
    expect(
      toNotification({ type: 'problem.created', tenantId: 't1', payload: problem({ severity: 2 }) } as RealtimeMessage),
    ).toBeNull();
    expect(
      toNotification({ type: 'problem.updated', tenantId: 't1', payload: problem({ severity: 5 }) } as RealtimeMessage),
    ).toBeNull();
  });

  it('maps root-cause results to the root-cause page', () => {
    const n = toNotification({
      type: 'rca.updated',
      tenantId: 't1',
      payload: {
        incidentId: 'INC-7',
        generatedAt: '2026-12-15T10:00:00Z',
        modelVersion: 'h1',
        candidates: [
          { id: 'c1', entity: 'erp-db-01', entityKind: 'host', hypothesis: 'x', confidence: 0.82, evidence: [] },
        ],
      },
    } as unknown as RealtimeMessage);
    expect(n).toMatchObject({ kind: 'rca', target: { type: 'rca', id: 'INC-7' } });
    expect(n?.subtitle).toBe('top hypothesis erp-db-01 (82%)');
  });
});
