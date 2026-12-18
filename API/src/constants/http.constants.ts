export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_ERROR: 500,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
} as const;

export const HEADERS = {
  AUTHORIZATION: 'authorization',
  TENANT: 'x-tenant-id',
  CORRELATION_ID: 'x-correlation-id',
  CONTENT_TYPE: 'Content-Type',
  JSON: 'application/json',
} as const;

export const MESSAGES = {
  INTERNAL: 'Something went wrong.',
  INVALID_JSON: 'Body must be JSON',
  INCIDENT_NOT_FOUND: 'Incident not found',
  HOST_NOT_FOUND: 'Host not found',
  PROBLEM_NOT_FOUND: 'Problem not found or already resolved',
  ALREADY_ACKNOWLEDGED: 'Already acknowledged by someone else.',
  CANNOT_ASSIGN: 'Your role cannot assign incidents.',
  NOTHING_TO_UPDATE: 'Nothing to update',
  ZABBIX_UNREACHABLE: 'Zabbix did not respond.',
} as const;

export const PLATFORM_MESSAGES = {
  DEV_ONLY: 'Developer tools are only available in the local runtime (npm run dev).',
  UNKNOWN_TARGET: 'target must be zabbix, kafka, realtime or itsm',
  UNKNOWN_ACTION: 'action must be raise-problem or drop-realtime',
} as const;
