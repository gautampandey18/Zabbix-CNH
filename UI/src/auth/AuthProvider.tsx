import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AuthProvider as OidcProvider, useAuth as useOidc, type AuthProviderProps } from 'react-oidc-context';
import { WebStorageStateStore } from 'oidc-client-ts';
import { env } from '@/config/env';
import { tokenProvider } from '@/auth/tokenProvider';
import { MOCK_ACCESS_TOKEN, STORAGE_KEYS } from '@/constants';

export const RETURN_TO_KEY = STORAGE_KEYS.RETURN_TO;

export interface AppAuth {
  isLoading: boolean;
  isAuthenticated: boolean;
  error?: string;
  profile?: { name: string; email: string };
  /** 'Microsoft Entra ID' or 'Local mock sign-in' – shown in the account menu. */
  method?: string;
  signIn: () => void;
  signOut: () => void;
}

const AuthContext = createContext<AppAuth | null>(null);

export function useAppAuth(): AppAuth {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAppAuth must be used inside <AppAuthProvider>');
  return ctx;
}

/** Exposed for tests and Storybook-style harnesses. */
export const AuthContextProvider = AuthContext.Provider;

/* ---------------- OIDC (Azure Entra ID, Authorization Code + PKCE) ---------------- */

const oidcConfig: AuthProviderProps = {
  authority: env.oidc.authority,
  client_id: env.oidc.clientId,
  redirect_uri: env.oidc.redirectUri,
  post_logout_redirect_uri: env.oidc.postLogoutRedirectUri,
  scope: env.oidc.scope,
  response_type: 'code',
  automaticSilentRenew: true,
  // sessionStorage: tokens do not outlive the browser tab.
  userStore: new WebStorageStateStore({ store: window.sessionStorage }),
  onSigninCallback: (user) => {
    // Drop ?code=&state= from the URL; <AuthCallback> then routes to the original deep link.
    const target = (user?.state as { returnTo?: string } | undefined)?.returnTo ?? '/';
    sessionStorage.setItem(RETURN_TO_KEY, target);
    window.history.replaceState({}, document.title, window.location.pathname);
  },
};

function OidcBridge({ children }: { children: ReactNode }) {
  const oidc = useOidc();

  // Layout effect: runs before the children's data-fetching effects, so the first request already has the token.
  useLayoutEffect(() => {
    tokenProvider.register(() => oidc.user?.access_token ?? null);
  }, [oidc]);

  // Silent renew failed (refresh token expired, password changed…) → session-expired dialog.
  useEffect(() => oidc.events.addSilentRenewError(() => tokenProvider.notifyUnauthorized()), [oidc.events]);

  const value = useMemo<AppAuth>(
    () => ({
      isLoading: oidc.isLoading || oidc.activeNavigator !== undefined,
      isAuthenticated: oidc.isAuthenticated,
      error: oidc.error?.message,
      profile: oidc.user
        ? { name: oidc.user.profile.name ?? 'User', email: (oidc.user.profile.email as string) ?? '' }
        : undefined,
      method: 'Microsoft Entra ID',
      signIn: () =>
        void oidc.signinRedirect({ state: { returnTo: window.location.pathname + window.location.search } }),
      signOut: () => void oidc.signoutRedirect(),
    }),
    [oidc],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/* ---------------- Mock (local runtime / mock API only – never QA, UAT or Prod) ---------------- */

function readMockSignedIn(): boolean {
  try {
    return window.sessionStorage.getItem(STORAGE_KEYS.MOCK_SIGNED_IN) === '1';
  } catch {
    return false;
  }
}

function MockAuth({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState(readMockSignedIn);
  // Layout effect: runs before the children's data-fetching effects, so the first request already has the token.
  useLayoutEffect(() => {
    tokenProvider.register(() => (signedIn ? MOCK_ACCESS_TOKEN : null));
  }, [signedIn]);
  const signIn = useCallback(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEYS.MOCK_SIGNED_IN, '1');
    } catch {
      /* private mode */
    }
    setSignedIn(true);
  }, []);
  const signOut = useCallback(() => {
    try {
      window.sessionStorage.removeItem(STORAGE_KEYS.MOCK_SIGNED_IN);
    } catch {
      /* ignore */
    }
    setSignedIn(false);
    window.history.replaceState({}, '', '/');
  }, []);
  const value = useMemo<AppAuth>(
    () => ({
      isLoading: false,
      isAuthenticated: signedIn,
      profile: signedIn ? { name: 'Dev User', email: 'dev.user@example.com' } : undefined,
      method: 'Local mock sign-in',
      signIn,
      signOut,
    }),
    [signedIn, signIn, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function AppAuthProvider({ children }: { children: ReactNode }) {
  if (env.authMode === 'mock') return <MockAuth>{children}</MockAuth>;
  return (
    <OidcProvider {...oidcConfig}>
      <OidcBridge>{children}</OidcBridge>
    </OidcProvider>
  );
}
