import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppAuthProvider, useAppAuth } from '@/auth/AuthProvider';
import { tokenProvider } from '@/auth/tokenProvider';

function Probe() {
  const auth = useAppAuth();
  return (
    <div>
      <p>{auth.isAuthenticated ? `in as ${auth.profile?.name} via ${auth.method}` : 'signed out'}</p>
      <button type="button" onClick={auth.signIn}>
        in
      </button>
      <button type="button" onClick={auth.signOut}>
        out
      </button>
    </div>
  );
}

describe('mock sign-in (local runtime)', () => {
  it('starts signed out, signs in with the mock token, survives a reload, signs out', async () => {
    const { unmount } = render(
      <AppAuthProvider>
        <Probe />
      </AppAuthProvider>,
    );
    expect(screen.getByText('signed out')).toBeInTheDocument();
    expect(await tokenProvider.getToken()).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'in' }));
    expect(screen.getByText('in as Dev User via Local mock sign-in')).toBeInTheDocument();
    expect(await tokenProvider.getToken()).toBe('mock-token');
    unmount();

    render(
      <AppAuthProvider>
        <Probe />
      </AppAuthProvider>,
    ); // "page reload" – sessionStorage remembers
    expect(screen.getByText(/in as Dev User/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'out' }));
    expect(screen.getByText('signed out')).toBeInTheDocument();
  });
});
