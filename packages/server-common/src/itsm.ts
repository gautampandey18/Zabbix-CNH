import { config } from './config.js';

/** Ticket as returned by the generic ITSM REST API (mock: services/zabbix-simulator/src/itsm.ts). */
export interface ItsmTicket {
  number: string;
  /** Incident id. */
  correlationId: string;
  state: string;
  priority: string;
  updatedAt: string;
}

export const ITSM_CLOSED_STATES = ['Resolved', 'Closed'];

/** Call the ITSM REST API (config.itsm.url + path) with the API token. Throws on HTTP errors. */
export async function itsmCall<T>(path: string, init: RequestInit = {}): Promise<T> {
  const call = () =>
    fetch(`${config.itsm.url}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${config.itsm.token}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(config.itsm.timeoutMs),
    });
  // One retry on network errors: the last message of an incident (e.g. resolved) gets no later re-sync.
  // Not for a timed-out create – the ticket may exist already (the next message finds it by correlationId).
  // ponytail: no outbox – a ticket can still miss a change if the ITSM tool is down for both tries.
  const res = await call().catch((e: Error) =>
    init.method === 'POST' && e.name === 'TimeoutError' ? Promise.reject(e) : call(),
  );
  if (!res.ok) throw new Error(`ITSM ${init.method ?? 'GET'} ${path} → HTTP ${res.status}`);
  return (await res.json()) as T;
}
