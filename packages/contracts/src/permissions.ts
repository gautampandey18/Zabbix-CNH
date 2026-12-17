import type { Role } from './domain.js';

/** Same map the portal uses; the API and gateway ENFORCE it, the portal only hides UI. */
export type Permission =
  | 'monitoring:read'
  | 'problems:ack'
  | 'incidents:read'
  | 'incidents:update'
  | 'incidents:assign'
  | 'correlation:read'
  | 'rca:read'
  | 'rca:feedback'
  | 'tenant:admin'
  | 'platform:admin';

const ALL_ENGINEER: Permission[] = [
  'monitoring:read',
  'problems:ack',
  'incidents:read',
  'incidents:update',
  'incidents:assign',
  'correlation:read',
  'rca:read',
  'rca:feedback',
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  viewer: ['monitoring:read', 'incidents:read'],
  operator: ['monitoring:read', 'problems:ack', 'incidents:read', 'incidents:update', 'correlation:read'],
  engineer: ALL_ENGINEER,
  tenant_admin: [...ALL_ENGINEER, 'tenant:admin'],
  platform_admin: [...ALL_ENGINEER, 'tenant:admin', 'platform:admin'],
};

export function permissionsForRoles(roles: readonly Role[]): Set<Permission> {
  const set = new Set<Permission>();
  roles.forEach((r) => ROLE_PERMISSIONS[r]?.forEach((p) => set.add(p)));
  return set;
}

export function hasPermission(roles: readonly Role[], p: Permission): boolean {
  return permissionsForRoles(roles).has(p);
}
