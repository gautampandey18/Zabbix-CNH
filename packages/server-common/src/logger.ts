/** Minimal structured JSON logger (stdout → Azure Monitor / Container Apps logs). */
type Level = 'debug' | 'info' | 'warn' | 'error';
const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const min = ORDER[(process.env.LOG_LEVEL as Level) ?? 'info'] ?? 20;

export function createLogger(service: string) {
  const log = (level: Level, msg: string, fields: Record<string, unknown> = {}) => {
    if (ORDER[level] < min) return;
    const line = { ts: new Date().toISOString(), level, service, msg, ...fields };
    // Never log tokens or full payloads with personal data.
    (level === 'error' ? console.error : console.log)(
      JSON.stringify(line, (_k, v) => (v instanceof Error ? { message: v.message, stack: v.stack } : v)),
    );
  };
  return {
    debug: (m: string, f?: Record<string, unknown>) => log('debug', m, f),
    info: (m: string, f?: Record<string, unknown>) => log('info', m, f),
    warn: (m: string, f?: Record<string, unknown>) => log('warn', m, f),
    error: (m: string, f?: Record<string, unknown>) => log('error', m, f),
  };
}
export type Logger = ReturnType<typeof createLogger>;
