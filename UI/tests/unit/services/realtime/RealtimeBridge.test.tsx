import { act, waitFor } from '@testing-library/react';
import { renderWithProviders } from '@tests/utils/renderWithProviders';
import { problem } from '@tests/fixtures/problem.fixture';
import type { RealtimeMessage } from '@/types/domain';
import { RealtimeBridge } from '@/services/realtime/RealtimeBridge';

// jest.mock is hoisted above the imports, so RealtimeBridge gets the fake client below.

const handlers = new Map<string, Set<(m: RealtimeMessage) => void>>();
jest.mock('@/services/realtime/realtime', () => ({
  realtime: {
    onStatus: () => () => undefined,
    onResync: () => () => undefined,
    start: jest.fn(),
    stop: jest.fn(),
    setTenant: jest.fn(),
    subscribe: (topic: string, h: (m: RealtimeMessage) => void) => {
      if (!handlers.has(topic)) handlers.set(topic, new Set());
      handlers.get(topic)!.add(h);
      return () => handlers.get(topic)?.delete(h);
    },
  },
}));

const emit = (topic: string, m: RealtimeMessage) => act(() => handlers.get(topic)?.forEach((h) => h(m)));

describe('RealtimeBridge', () => {
  beforeEach(() => handlers.clear());

  it('subscribes per permission and turns live events into bell items and toasts', async () => {
    const { store } = renderWithProviders(<RealtimeBridge />, { roles: ['viewer'] });
    await waitFor(() => expect(handlers.get('problems')?.size).toBe(1));
    expect(handlers.get('incidents')?.size).toBe(1); // viewers read incidents…
    expect(handlers.get('rca')?.size ?? 0).toBe(0); // …but not root-cause results

    emit('problems', {
      type: 'problem.created',
      tenantId: 't1',
      payload: problem({ id: 'x1', severity: 5 }),
    } as RealtimeMessage);
    expect(store.getState().notifications.items.map((n) => n.id)).toEqual(['problem:x1']);
    expect(store.getState().ui.toasts.at(-1)).toMatchObject({
      severity: 'error',
      message: expect.stringMatching(/^New Disaster problem on/),
    });

    emit('problems', {
      type: 'problem.created',
      tenantId: 't1',
      payload: problem({ id: 'x2', severity: 2 }),
    } as RealtimeMessage);
    expect(store.getState().notifications.items).toHaveLength(1); // Warning is not bell-worthy
  });

  it('engineers also get incident and RCA notifications', async () => {
    renderWithProviders(<RealtimeBridge />, { roles: ['engineer'] });
    await waitFor(() => expect(handlers.get('incidents')?.size).toBe(1));
    expect(handlers.get('rca')?.size).toBe(1);
  });
});
