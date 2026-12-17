/** Application identity and ports. */
export const APP = {
  NAME: 'Zabbix-CNH',
  DEFAULT_TITLE: 'Zabbix-CNH AIOps Portal',
  UI_PORT: 3000,
  API_PORT: 6200,
} as const;

/** Mock sign-in token accepted by local services when AUTH_MODE=mock (never in QA/UAT/Prod). */
export const MOCK_ACCESS_TOKEN = 'mock-token';
