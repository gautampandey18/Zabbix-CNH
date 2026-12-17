import { getUserTenants, type Principal } from '@zabbix-cnh/server-common';
import type { CurrentUser } from '@zabbix-cnh/contracts';

/** Current user with tenant memberships and roles per tenant. */
export async function getCurrentUser(user: Principal): Promise<CurrentUser> {
  const { tenants, defaultTenantId } = await getUserTenants(user.id);
  return { id: user.id, name: user.name, email: user.email, tenants, defaultTenantId };
}
