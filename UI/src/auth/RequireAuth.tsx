import { useAppAuth } from '@/auth/AuthProvider';
import { SignInPage } from '@/auth/SignInPage';
import { FullPageLoader } from '@/design-system/LoadingState';
import type { ReactNode } from 'react';

/** Gate for the whole authenticated app: shows the sign-in page until there is a session. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const auth = useAppAuth();
  if (auth.isLoading) return <FullPageLoader label="Signing you in…" />;
  if (!auth.isAuthenticated || auth.error) return <SignInPage error={auth.error} onSignIn={auth.signIn} />;
  return <>{children}</>;
}
