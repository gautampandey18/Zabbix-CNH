import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@tests/utils/renderWithProviders';
import { SessionExpiredDialog } from '@/layout/SessionExpiredDialog';
import { tokenProvider } from '@/auth/tokenProvider';

describe('SessionExpiredDialog', () => {
  it('opens on a 401 notification and closes after signing in again (mock auth)', async () => {
    const { store } = renderWithProviders(<SessionExpiredDialog />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    tokenProvider.notifyUnauthorized();
    expect(await screen.findByRole('dialog', { name: 'Your session has expired' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sign in again' }));
    await waitFor(() => expect(store.getState().ui.sessionExpired).toBe(false));
  });
});
