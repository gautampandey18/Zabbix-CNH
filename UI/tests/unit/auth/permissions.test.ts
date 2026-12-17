import { hasAll, permissionsForRoles } from '@/auth/permissions';

describe('role → permission mapping', () => {
  it('viewer can read but not act', () => {
    const p = permissionsForRoles(['viewer']);
    expect(p.has('monitoring:read')).toBe(true);
    expect(p.has('problems:ack')).toBe(false);
    expect(p.has('rca:read')).toBe(false);
  });

  it('merges permissions from multiple roles', () => {
    const p = permissionsForRoles(['viewer', 'operator']);
    expect(hasAll(p, ['monitoring:read', 'problems:ack', 'correlation:read'])).toBe(true);
    expect(p.has('rca:read')).toBe(false);
  });

  it('only platform_admin gets platform:admin', () => {
    expect(permissionsForRoles(['tenant_admin']).has('platform:admin')).toBe(false);
    expect(permissionsForRoles(['platform_admin']).has('platform:admin')).toBe(true);
  });

  it('no roles → no permissions', () => {
    expect(permissionsForRoles([]).size).toBe(0);
  });
});
