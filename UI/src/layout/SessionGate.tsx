import { Box } from '@mui/material';
import { useGetMeQuery } from '@/services/api/sessionApi';
import { errorMessage } from '@/services/api/baseQuery';
import { useAppSelector } from '@/store/hooks';
import { selectActiveTenantId } from '@/store/tenantSlice';
import { FullPageLoader } from '@/design-system/LoadingState';
import { ErrorState } from '@/design-system/ErrorState';
import { EmptyState } from '@/design-system/EmptyState';
import type { ReactNode } from 'react';

/**
 * Loads the user profile + tenant memberships from the Next.js backend
 * (/api/me) and blocks rendering until a tenant context exists.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const { data, error, isLoading, refetch } = useGetMeQuery();
  const tenantId = useAppSelector(selectActiveTenantId);

  if (isLoading) return <FullPageLoader label="Loading your workspace…" />;
  if (error) {
    return (
      <Box sx={{ p: 4, maxWidth: 640, mx: 'auto' }}>
        <ErrorState title="Could not load your profile" message={errorMessage(error)} onRetry={refetch} />
      </Box>
    );
  }
  if (data && data.tenants.length === 0) {
    return (
      <EmptyState
        title="No tenant access"
        description="Your account is not assigned to any tenant yet. Contact your administrator."
      />
    );
  }
  if (!tenantId) return <FullPageLoader label="Selecting tenant…" />;
  return <>{children}</>;
}
