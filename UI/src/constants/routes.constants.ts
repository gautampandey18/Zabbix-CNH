/** Every UI route path in one place (navigation, links and the router all use these). */
export const ROUTES = {
  ROOT: '/',
  AUTH_CALLBACK: '/auth/callback',
  FORBIDDEN: '/forbidden',
  MONITORING: '/monitoring',
  HOSTS: '/monitoring/hosts',
  HOST_DETAIL: '/monitoring/hosts/:hostId',
  PROBLEMS: '/monitoring/problems',
  INCIDENTS: '/aiops/incidents',
  INCIDENT_DETAIL: '/aiops/incidents/:incidentId',
  CORRELATION: '/aiops/correlation',
  ROOT_CAUSE: '/aiops/root-cause',
  INTEGRATIONS: '/platform/integrations',
  SYSTEM_STATES: '/reference/states',
  VALIDATION_RULES: '/reference/validation',
} as const;

/** Builders for parameterised routes. */
export const routeTo = {
  host: (hostId: string) => `${ROUTES.HOSTS}/${encodeURIComponent(hostId)}`,
  incident: (incidentId: string) => `${ROUTES.INCIDENTS}/${encodeURIComponent(incidentId)}`,
  correlation: (incidentId: string) => `${ROUTES.CORRELATION}?incident=${encodeURIComponent(incidentId)}`,
  rootCause: (incidentId: string) => `${ROUTES.ROOT_CAUSE}?incident=${encodeURIComponent(incidentId)}`,
};

/** Route path relative to the app shell (react-router child routes have no leading slash). */
export const relative = (path: string) => path.replace(/^\//, '');
