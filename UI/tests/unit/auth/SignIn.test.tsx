import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material';
import { AuthContextProvider, type AppAuth } from '@/auth/AuthProvider';
import { RequireAuth } from '@/auth/RequireAuth';
import { buildTheme } from '@/theme/theme';

function renderGate(auth: Partial<AppAuth>) {
  const value: AppAuth = { isLoading: false, isAuthenticated: false, signIn: jest.fn(), signOut: jest.fn(), ...auth };
  render(
    <ThemeProvider theme={buildTheme('light')}>
      <AuthContextProvider value={value}>
        <RequireAuth>
          <p>app</p>
        </RequireAuth>
      </AuthContextProvider>
    </ThemeProvider>,
  );
  return value;
}

describe('RequireAuth / SignInPage', () => {
  it('shows the sign-in page without a session', async () => {
    const auth = renderGate({});
    expect(screen.getByRole('heading', { name: /Sign in to/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Sign in/ }));
    expect(auth.signIn).toHaveBeenCalled();
    expect(screen.queryByText('app')).not.toBeInTheDocument();
  });

  it('shows the failure state with retry', () => {
    renderGate({ error: 'AADSTS50105: user not assigned' });
    expect(screen.getByRole('heading', { name: 'We couldn’t sign you in' })).toBeInTheDocument();
    expect(screen.getByText('AADSTS50105: user not assigned')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('renders the app when signed in', () => {
    renderGate({ isAuthenticated: true });
    expect(screen.getByText('app')).toBeInTheDocument();
  });
});
