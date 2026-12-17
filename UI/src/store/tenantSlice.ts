import { createSelector, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Role, Tenant } from '@/types/domain';
import { permissionsForRoles } from '@/auth/permissions';
import { STORAGE_KEYS } from '@/constants';

export const TENANT_STORAGE_KEY = STORAGE_KEYS.ACTIVE_TENANT;

export interface TenantState {
  tenants: Tenant[];
  activeTenantId: string | null;
}

const initialState: TenantState = { tenants: [], activeTenantId: null };

function readStoredTenant(): string | null {
  try {
    return window.localStorage.getItem(TENANT_STORAGE_KEY);
  } catch {
    return null;
  }
}

const tenantSlice = createSlice({
  name: 'tenant',
  initialState,
  reducers: {
    /** Called once /api/me resolves. Picks remembered → default → first tenant. */
    tenantsLoaded(state, action: PayloadAction<{ tenants: Tenant[]; defaultTenantId?: string }>) {
      const { tenants, defaultTenantId } = action.payload;
      state.tenants = tenants;
      const ids = new Set(tenants.map((t) => t.id));
      const remembered = readStoredTenant();
      state.activeTenantId =
        (remembered && ids.has(remembered) && remembered) ||
        (defaultTenantId && ids.has(defaultTenantId) && defaultTenantId) ||
        tenants[0]?.id ||
        null;
    },
    tenantChanged(state, action: PayloadAction<string>) {
      if (!state.tenants.some((t) => t.id === action.payload)) return;
      state.activeTenantId = action.payload;
    },
  },
});

export const { tenantsLoaded, tenantChanged } = tenantSlice.actions;
export default tenantSlice.reducer;

type WithTenant = { tenant: TenantState };

export const selectTenants = (s: WithTenant) => s.tenant.tenants;
export const selectActiveTenantId = (s: WithTenant) => s.tenant.activeTenantId;
export const selectActiveTenant = createSelector(
  [selectTenants, selectActiveTenantId],
  (tenants, id) => tenants.find((t) => t.id === id) ?? null,
);
const EMPTY_ROLES: Role[] = [];
export const selectActiveRoles = createSelector([selectActiveTenant], (t) => t?.roles ?? EMPTY_ROLES);
export const selectPermissions = createSelector([selectActiveRoles], (roles) => permissionsForRoles(roles));
