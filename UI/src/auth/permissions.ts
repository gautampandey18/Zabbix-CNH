import type { Role } from '@/types/domain';

/**
 * Fine-grained permissions the UI checks. Roles are mapped to permissions
 * here so screens never test role names directly – adding a role is a
 * one-line change and the backend stays the source of truth for enforcement.
 */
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

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  viewer: ['monitoring:read', 'incidents:read'],
  operator: ['monitoring:read', 'problems:ack', 'incidents:read', 'incidents:update', 'correlation:read'],
  engineer: [
    'monitoring:read',
    'problems:ack',
    'incidents:read',
    'incidents:update',
    'incidents:assign',
    'correlation:read',
    'rca:read',
    'rca:feedback',
  ],
  tenant_admin: [
    'monitoring:read',
    'problems:ack',
    'incidents:read',
    'incidents:update',
    'incidents:assign',
    'correlation:read',
    'rca:read',
    'rca:feedback',
    'tenant:admin',
  ],
  platform_admin: [
    'monitoring:read',
    'problems:ack',
    'incidents:read',
    'incidents:update',
    'incidents:assign',
    'correlation:read',
    'rca:read',
    'rca:feedback',
    'tenant:admin',
    'platform:admin',
  ],
};

export function permissionsForRoles(roles: readonly Role[]): Set<Permission> {
  const set = new Set<Permission>();
  roles.forEach((r) => ROLE_PERMISSIONS[r]?.forEach((p) => set.add(p)));
  return set;
}

export function hasAll(granted: Set<Permission>, required: Permission | Permission[]): boolean {
  const list = Array.isArray(required) ? required : [required];
  return list.every((p) => granted.has(p));
}
