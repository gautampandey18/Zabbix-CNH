import { hasPermission, type Permission, type Role, type Tenant } from '@zabbix-cnh/contracts';
import { db } from './db.js';
import { HttpError, forbidden } from './errors.js';
import type { Principal } from './auth.js';

/** Tenants and per-tenant roles of a user (source of truth: user_tenant_roles). */
export async function getUserTenants(userId: string): Promise<{ tenants: Tenant[]; defaultTenantId?: string }> {
  const { rows } = await db().query<{ id: string; name: string; roles: Role[]; is_default: boolean }>(
    `SELECT t.id, t.name, array_agg(r.role ORDER BY r.role) AS roles, bool_or(r.is_default) AS is_default
       FROM user_tenant_roles r JOIN tenants t ON t.id = r.tenant_id
      WHERE r.user_id = $1
      GROUP BY t.id, t.name ORDER BY t.name`,
    [userId],
  );
  return {
    tenants: rows.map((r) => ({ id: r.id, name: r.name, roles: r.roles })),
    defaultTenantId: rows.find((r) => r.is_default)?.id,
  };
}

export async function getRolesInTenant(userId: string, tenantId: string): Promise<Role[]> {
  const { rows } = await db().query<{ role: Role }>(
    'SELECT role FROM user_tenant_roles WHERE user_id = $1 AND tenant_id = $2',
    [userId, tenantId],
  );
  return rows.map((r) => r.role);
}

export interface TenantContext {
  user: Principal;
  tenantId: string;
  roles: Role[];
  can: (p: Permission) => boolean;
}

/** Resolves X-Tenant-Id, checks membership and the required permission. Throws 403 otherwise. */
export async function requireTenant(
  user: Principal,
  tenantId: string | null | undefined,
  perm: Permission,
): Promise<TenantContext> {
  if (!tenantId) throw new HttpError(400, 'X-Tenant-Id header is required');
  const roles = await getRolesInTenant(user.id, tenantId);
  if (roles.length === 0) throw forbidden('You are not a member of this tenant.');
  if (!hasPermission(roles, perm)) throw forbidden();
  return { user, tenantId, roles, can: (p) => hasPermission(roles, p) };
}

/** Zabbix host groups that belong to a tenant (tenant isolation for every Zabbix API call). */
export async function getTenantHostGroups(tenantId: string): Promise<string[]> {
  const { rows } = await db().query<{ group_name: string }>(
    'SELECT group_name FROM tenant_host_groups WHERE tenant_id = $1',
    [tenantId],
  );
  return rows.map((r) => r.group_name);
}
