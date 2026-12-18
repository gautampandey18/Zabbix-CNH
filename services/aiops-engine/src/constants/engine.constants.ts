/** AIOps engine settings. Environment variables override the defaults. */
export const ENGINE = {
  CONSUMER_GROUP: 'aiops-engine',
  CLIENT_SUFFIX: 'engine',
  KAFKA_SESSION_TIMEOUT_MS: 30_000,
  /** Wait this long after the last change to an incident before re-running RCA. */
  RCA_DEBOUNCE_MS: Number(process.env.RCA_DEBOUNCE_MS ?? 15_000),
  /** host group → tenant mapping cache. */
  GROUP_MAP_TTL_MS: 60_000,
  SYSTEM_AUTHOR: 'Correlation engine',
  ZABBIX_AUTHOR: 'Zabbix',
  RCA_AUTHOR: 'AIOps model',
  ANOMALY_AUTHOR: 'Anomaly detection',
  ANOMALY_GROUP: 'aiops-anomaly',
  ITSM_GROUP: 'itsm-connector',
  ITSM_AUTHOR: 'ITSM connector',
} as const;
