import type { AppEnv } from '@/config/env';

export type { AppEnv };

export const env: AppEnv = {
  appName: 'Zabbix-CNH (test)',
  authMode: 'mock',
  oidc: {
    authority: 'https://idp.test',
    clientId: 'test-client',
    scope: 'openid',
    redirectUri: 'http://localhost/auth/callback',
    postLogoutRedirectUri: 'http://localhost/',
  },
  apiBaseUrl: 'http://localhost/api',
  wsUrl: 'ws://localhost/ws',
  devTools: true,
};
