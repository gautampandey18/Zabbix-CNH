import { Navigate } from 'react-router-dom';
import { useAppSelector } from '@/store/hooks';
import { selectPermissions } from '@/store/tenantSlice';
import { hasAll, type Permission } from '@/auth/permissions';
import { ROUTES } from '@/constants';
import type { ReactNode } from 'react';

export function usePermission(required: Permission | Permission[]): boolean {
  const granted = useAppSelector(selectPermissions);
  return hasAll(granted, required);
}

/**
 * Renders children only if the user holds the permission(s) in the
 * ACTIVE tenant. Hides UI – it is not a security boundary; the Next.js
 * API enforces the same rules.
 */
export function Can({
  perform,
  fallback = null,
  children,
}: {
  perform: Permission | Permission[];
  fallback?: ReactNode;
  children: ReactNode;
}) {
  return usePermission(perform) ? <>{children}</> : <>{fallback}</>;
}

/** Route-level guard: sends users without access to /forbidden. */
export function RequirePermission({ perform, children }: { perform: Permission | Permission[]; children: ReactNode }) {
  return usePermission(perform) ? <>{children}</> : <Navigate to={ROUTES.FORBIDDEN} replace />;
}
