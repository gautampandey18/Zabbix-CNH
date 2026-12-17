import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeAuth, mockFetch, renderWithProviders } from '@tests/utils/renderWithProviders';
import { DevTools } from '@/layout/DevTools';

afterEach(() => jest.restoreAllMocks());

describe('DevTools (local runtime)', () => {
  it('drives the simulator and the client-side failure modes', async () => {
    const bodies: unknown[] = [];
    mockFetch({
      'POST /api/dev/simulate': async (req: Request) => {
        bodies.push(await req.clone().json());
        return { ok: true, message: 'done' };
      },
    });
    const { store } = renderWithProviders(<DevTools />, { roles: ['engineer'] });
    expect(screen.getByText('Engineer')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Raise test problem' }));
    await userEvent.click(screen.getByRole('button', { name: 'Drop live connection' }));
    await waitFor(() =>
      expect(bodies).toEqual([{ action: 'raise-problem', severity: 4 }, { action: 'drop-realtime' }]),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Make next API call fail' }));
    expect(store.getState().ui.failNextRequest).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Expire session' }));
    expect(store.getState().ui.sessionExpired).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Show sign-in screen' }));
    expect(fakeAuth.signOut).toHaveBeenCalled();
  });
});
