import { makeStore } from '@/store/store';
import { failNextRequestSet } from '@/store/uiSlice';
import { platformApi } from '@/features/platform/api/platformApi';
import { tenantsLoaded } from '@/store/tenantSlice';
import { errorMessage } from '@/services/api/baseQuery';

afterEach(() => jest.restoreAllMocks());

describe('baseQuery', () => {
  it('"Make next API call fail" fails exactly one request with 503', async () => {
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(
        async () => new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }),
      );
    const store = makeStore();
    store.dispatch(tenantsLoaded({ tenants: [{ id: 't1', name: 'T', roles: ['viewer'] }] }));
    store.dispatch(failNextRequestSet(true));
    const first = await store.dispatch(
      platformApi.endpoints.getNotifications.initiate(undefined, { forceRefetch: true }),
    );
    expect(errorMessage(first.error)).toMatch(/Simulated failure/);
    expect(fetchSpy).not.toHaveBeenCalled();
    const second = await store.dispatch(
      platformApi.endpoints.getNotifications.initiate(undefined, { forceRefetch: true }),
    );
    expect(second.data).toEqual([]);
    expect(store.getState().ui.failNextRequest).toBe(false);
  });

  it('retries a read once after a network failure', async () => {
    let calls = 0;
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      calls += 1;
      if (calls === 1) throw new TypeError('Failed to fetch');
      return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    const store = makeStore();
    store.dispatch(tenantsLoaded({ tenants: [{ id: 't1', name: 'T', roles: ['viewer'] }] }));
    const r = await store.dispatch(platformApi.endpoints.getNotifications.initiate());
    expect(r.data).toEqual([]);
    expect(calls).toBe(2);
  });

  it('opens the session-expired state on 401', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ message: 'expired' }), { status: 401 }));
    const store = makeStore();
    store.dispatch(tenantsLoaded({ tenants: [{ id: 't1', name: 'T', roles: ['viewer'] }] }));
    await store.dispatch(platformApi.endpoints.getNotifications.initiate());
    expect(store.getState().ui.sessionExpired).toBe(true);
  });
});
