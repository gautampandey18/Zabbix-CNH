import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeAuth, renderWithProviders } from '@tests/utils/renderWithProviders';
import { UserMenu } from '@/layout/UserMenu';

describe('UserMenu', () => {
  it('shows tenant, role and links, and signs out', async () => {
    renderWithProviders(<UserMenu />, { roles: ['tenant_admin'] });
    await userEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    expect(screen.getByText('Tenant One')).toBeInTheDocument();
    expect(screen.getByText('Tenant admin')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Integrations' })).toHaveAttribute('href', '/platform/integrations');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    expect(fakeAuth.signOut).toHaveBeenCalled();
  });
});
