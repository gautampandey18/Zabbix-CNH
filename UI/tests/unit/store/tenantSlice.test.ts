import { makeStore } from '@/store/store';
import {
  TENANT_STORAGE_KEY,
  selectActiveTenant,
  selectPermissions,
  tenantChanged,
  tenantsLoaded,
} from '@/store/tenantSlice';
import type { Tenant } from '@/types/domain';

const tenants: Tenant[] = [
  { id: 'agri', name: 'Agriculture', roles: ['viewer'] },
  { id: 'cons', name: 'Construction', roles: ['engineer'] },
];

describe('tenant context', () => {
  it('selects the backend default tenant when nothing is remembered', () => {
    const store = makeStore();
    store.dispatch(tenantsLoaded({ tenants, defaultTenantId: 'cons' }));
    expect(selectActiveTenant(store.getState())?.id).toBe('cons');
  });

  it('prefers the remembered tenant if the user still belongs to it', () => {
    localStorage.setItem(TENANT_STORAGE_KEY, 'agri');
    const store = makeStore();
    store.dispatch(tenantsLoaded({ tenants, defaultTenantId: 'cons' }));
    expect(selectActiveTenant(store.getState())?.id).toBe('agri');
  });

  it('ignores a remembered tenant the user lost access to', () => {
    localStorage.setItem(TENANT_STORAGE_KEY, 'gone');
    const store = makeStore();
    store.dispatch(tenantsLoaded({ tenants }));
    expect(selectActiveTenant(store.getState())?.id).toBe('agri');
  });

  it('permissions follow the active tenant role', () => {
    const store = makeStore();
    store.dispatch(tenantsLoaded({ tenants }));
    expect(selectPermissions(store.getState()).has('rca:read')).toBe(false);
    store.dispatch(tenantChanged('cons'));
    expect(selectPermissions(store.getState()).has('rca:read')).toBe(true);
    expect(localStorage.getItem(TENANT_STORAGE_KEY)).toBe('cons');
  });

  it('rejects switching to a tenant the user is not a member of', () => {
    const store = makeStore();
    store.dispatch(tenantsLoaded({ tenants }));
    store.dispatch(tenantChanged('evil'));
    expect(selectActiveTenant(store.getState())?.id).toBe('agri');
  });

  it('wipes the tenant-scoped API cache on switch', () => {
    const store = makeStore();
    store.dispatch(tenantsLoaded({ tenants }));
    const before = store.getState().api;
    store.dispatch(tenantChanged('cons'));
    expect(store.getState().api).not.toBe(before);
    expect(Object.keys(store.getState().api.queries)).toHaveLength(0);
  });
});
