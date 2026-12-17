import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from '@tests/utils/renderWithProviders';
import { Can, RequirePermission } from '@/auth/Can';
import { SideNav } from '@/layout/SideNav';
import { TenantSwitcher } from '@/layout/TenantSwitcher';
import { selectActiveTenantId } from '@/store/tenantSlice';

describe('<Can>', () => {
  it('renders fallback without permission', () => {
    renderWithProviders(
      <Can perform="problems:ack" fallback={<span>read-only</span>}>
        <button>Ack</button>
      </Can>,
      { roles: ['viewer'] },
    );
    expect(screen.queryByRole('button', { name: 'Ack' })).not.toBeInTheDocument();
    expect(screen.getByText('read-only')).toBeInTheDocument();
  });

  it('renders children with permission', () => {
    renderWithProviders(
      <Can perform="problems:ack">
        <button>Ack</button>
      </Can>,
      { roles: ['operator'] },
    );
    expect(screen.getByRole('button', { name: 'Ack' })).toBeInTheDocument();
  });
});

describe('<RequirePermission>', () => {
  it('redirects to /forbidden', () => {
    renderWithProviders(
      <Routes>
        <Route
          path="/rca"
          element={
            <RequirePermission perform="rca:read">
              <p>RCA</p>
            </RequirePermission>
          }
        />
        <Route path="/forbidden" element={<p>Forbidden</p>} />
      </Routes>,
      { roles: ['viewer'], route: '/rca' },
    );
    expect(screen.getByText('Forbidden')).toBeInTheDocument();
  });
});

describe('<SideNav>', () => {
  it('viewer sees monitoring + incidents only', () => {
    renderWithProviders(<SideNav />, { roles: ['viewer'], route: '/monitoring' });
    expect(screen.getByRole('link', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Incidents' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Root cause' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Correlation' })).not.toBeInTheDocument();
  });

  it('engineer sees all AIOps screens', () => {
    renderWithProviders(<SideNav />, { roles: ['engineer'], route: '/aiops/incidents' });
    ['Incidents', 'Correlation', 'Root cause'].forEach((n) =>
      expect(screen.getByRole('link', { name: n })).toBeInTheDocument(),
    );
  });

  it('highlights the most specific matching item', () => {
    renderWithProviders(<SideNav />, { roles: ['viewer'], route: '/monitoring/hosts/h1' });
    expect(screen.getByRole('link', { name: 'Hosts' })).toHaveClass('Mui-selected');
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveClass('Mui-selected');
  });
});

describe('<TenantSwitcher>', () => {
  it('is hidden for single-tenant users', () => {
    renderWithProviders(<TenantSwitcher />);
    expect(screen.queryByLabelText('Tenant')).not.toBeInTheDocument();
  });

  it('switches tenant and updates nav permissions', async () => {
    const { store } = renderWithProviders(
      <>
        <TenantSwitcher />
        <SideNav />
      </>,
      {
        tenants: [
          { id: 'a', name: 'Agriculture', roles: ['viewer'] },
          { id: 'c', name: 'Construction', roles: ['engineer'] },
        ],
        route: '/monitoring',
      },
    );
    expect(screen.queryByRole('link', { name: 'Root cause' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('combobox', { name: /Tenant/ }));
    await userEvent.click(screen.getByRole('option', { name: 'Construction' }));
    expect(selectActiveTenantId(store.getState())).toBe('c');
    expect(screen.getByRole('link', { name: 'Root cause' })).toBeInTheDocument();
  });
});
