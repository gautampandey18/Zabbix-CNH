import { APP, ROUTES } from '@/constants';
/**
 * Single typed entry point for runtime configuration.
 * Everything Vite exposes via import.meta.env is read here only, so the rest
 * of the app (and Jest, via moduleNameMapper) never touches import.meta.
 */
export interface AppEnv {
  appName: string;
  authMode: 'oidc' | 'mock';
  oidc: {
    authority: string;
    clientId: string;
    scope: string;
    redirectUri: string;
    postLogoutRedirectUri: string;
  };
  apiBaseUrl: string;
  wsUrl: string;
  /** Developer tools in the side bar (local runtime only: VITE_DEV_TOOLS=true). */
  devTools: boolean;
}

const e = import.meta.env;
const origin = typeof window !== 'undefined' ? window.location.origin : '';

function toWsUrl(value: string): string {
  if (/^wss?:\/\//.test(value)) return value;
  const wsOrigin = origin.replace(/^http/, 'ws');
  return `${wsOrigin}${value.startsWith('/') ? '' : '/'}${value}`;
}

export const env: AppEnv = {
  appName: e.VITE_APP_NAME ?? APP.DEFAULT_TITLE,
  authMode: e.VITE_AUTH_MODE === 'mock' ? 'mock' : 'oidc',
  oidc: {
    authority: e.VITE_OIDC_AUTHORITY ?? '',
    clientId: e.VITE_OIDC_CLIENT_ID ?? '',
    scope: e.VITE_OIDC_SCOPE ?? 'openid profile email',
    redirectUri: `${origin}${e.VITE_OIDC_REDIRECT_PATH ?? ROUTES.AUTH_CALLBACK}`,
    postLogoutRedirectUri: `${origin}${e.VITE_OIDC_POST_LOGOUT_PATH ?? '/'}`,
  },
  apiBaseUrl: e.VITE_API_BASE_URL ?? '/api',
  wsUrl: toWsUrl(e.VITE_WS_URL ?? '/ws'),
  devTools: e.VITE_DEV_TOOLS === 'true',
};
