import { render, type RenderOptions } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@mui/material';
import { AuthContextProvider, type AppAuth } from '@/auth/AuthProvider';
import { makeStore, type AppStore } from '@/store/store';
import { tenantsLoaded } from '@/store/tenantSlice';
import { buildTheme } from '@/theme/theme';
import type { Role, Tenant } from '@/types/domain';
import type { ReactElement, ReactNode } from 'react';

export const fakeAuth: AppAuth = {
  isLoading: false,
  isAuthenticated: true,
  profile: { name: 'Test User', email: 'test@example.com' },
  signIn: jest.fn(),
  signOut: jest.fn(),
};

export interface ProviderOptions extends Omit<RenderOptions, 'wrapper'> {
  /** Roles in the active tenant (shortcut). */
  roles?: Role[];
  tenants?: Tenant[];
  route?: string;
  store?: AppStore;
}

export function renderWithProviders(ui: ReactElement, opts: ProviderOptions = {}) {
  const { roles = ['viewer'], route = '/', ...rest } = opts;
  const tenants = opts.tenants ?? [{ id: 't1', name: 'Tenant One', roles }];
  const store = opts.store ?? makeStore();
  store.dispatch(tenantsLoaded({ tenants }));

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <ThemeProvider theme={buildTheme('light')}>
          <AuthContextProvider value={fakeAuth}>
            <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
          </AuthContextProvider>
        </ThemeProvider>
      </Provider>
    );
  }

  return { store, ...render(ui, { wrapper: Wrapper, ...rest }) };
}

/** Route fetch calls to JSON fixtures by "METHOD path" prefix. */
export function mockFetch(routes: Record<string, unknown | ((req: Request) => unknown)>) {
  return jest.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
    const req = input instanceof Request ? input : new Request(String(input));
    const url = new URL(req.url, 'http://localhost');
    const key = Object.keys(routes).find((k) => {
      const [method, path] = k.split(' ');
      return method === req.method && url.pathname.startsWith(path);
    });
    if (!key) return new Response(JSON.stringify({ message: 'not mocked' }), { status: 404 });
    const handler = routes[key];
    const body = typeof handler === 'function' ? await (handler as (r: Request) => unknown)(req) : handler;
    return new Response(JSON.stringify(body ?? {}), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
}
