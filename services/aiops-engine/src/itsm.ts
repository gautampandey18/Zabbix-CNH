import { TOPICS, type Incident, type IncidentStatus, type RealtimeMessage } from '@zabbix-cnh/contracts';
import {
  addTimeline,
  config,
  consume,
  createLogger,
  getIncident,
  itsmCall as itsm,
  publishRealtime,
  type ConsumerHandle,
  type ItsmTicket,
} from '@zabbix-cnh/server-common';
import { ENGINE } from './constants/engine.constants.js';

/*
 * Generic ITSM connector: aiops.incidents â”€â”€â–¶ ticket in the ITSM tool (REST).
 * The ticket carries the incident id as correlationId, so the connector keeps no state of its own: every incident
 * message re-syncs its ticket (create when severe enough, follow status changes). A failed call is repaired by the
 * next message for that incident.
 * Local: the mock ITSM in the Zabbix simulator. Real tool (ServiceNow, Jira SM, â€¦): map these 3 calls in an adapter.
 */
const log = createLogger('itsm-connector');

export type Ticket = Pick<ItsmTicket, 'number' | 'correlationId' | 'state' | 'priority'>;

const STATE: Record<IncidentStatus, string> = {
  open: 'New',
  investigating: 'In Progress',
  mitigated: 'In Progress',
  resolved: 'Resolved',
};
/** Zabbix severity 5 Disaster â†’ P1 â€¦ â‰¤2 â†’ P4. */
export const priorityOf = (severity: number) => `P${Math.max(1, Math.min(4, 6 - severity))}`;

export type TicketAction =
  { kind: 'create'; state: string; priority: string } | { kind: 'update'; state: string; number: string };

/** What to do with the ticket of this incident (pure â€“ unit-tested). */
export function ticketAction(
  inc: Pick<Incident, 'severity' | 'status'>,
  ticket: Ticket | undefined,
  minSeverity: number,
): TicketAction | null {
  const state = STATE[inc.status];
  if (!ticket)
    return inc.severity >= minSeverity && inc.status !== 'resolved'
      ? { kind: 'create', state, priority: priorityOf(inc.severity) }
      : null;
  return ticket.state === state ? null : { kind: 'update', state, number: ticket.number };
}

async function note(inc: Incident, text: string) {
  await addTimeline(inc.id, 'comment', text, ENGINE.ITSM_AUTHOR);
  // Re-publishing comes back to this connector as a no-op (ticket already in sync).
  const fresh = await getIncident(inc.id, inc.tenantId);
  if (fresh)
    await publishRealtime(TOPICS.incidents, { type: 'incident.updated', tenantId: inc.tenantId, payload: fresh });
}

export async function syncTicket(inc: Incident): Promise<void> {
  const [ticket] = await itsm<Ticket[]>(`/tickets?correlationId=${encodeURIComponent(inc.id)}`);
  const action = ticketAction(inc, ticket, config.itsm.minSeverity);
  if (!action) return;
  if (action.kind === 'create') {
    const t = await itsm<Ticket>('/tickets', {
      method: 'POST',
      body: JSON.stringify({
        correlationId: inc.id,
        title: `[${inc.id}] ${inc.title}`,
        description: `Affected services: ${inc.affectedServices.join(', ') || 'â€“'} Â· ${inc.correlatedProblemCount} correlated problems`,
        priority: action.priority,
        state: action.state,
      }),
    });
    log.info('ticket created', { incident: inc.id, ticket: t.number });
    await note(inc, `ITSM ticket ${t.number} created (${t.priority})`);
  } else {
    await itsm<Ticket>(`/tickets/${encodeURIComponent(action.number)}`, {
      method: 'PATCH',
      body: JSON.stringify({ state: action.state, note: `Incident ${inc.id} is now ${inc.status}` }),
    });
    log.info('ticket updated', { incident: inc.id, ticket: action.number, state: action.state });
    await note(inc, `ITSM ticket ${action.number} â†’ ${action.state}`);
  }
}

export function startItsmConnector(): Promise<ConsumerHandle> {
  return consume({
    topics: [TOPICS.incidents],
    groupId: ENGINE.ITSM_GROUP,
    clientSuffix: 'itsm',
    onMessage: async ({ value }) => {
      let m: RealtimeMessage;
      try {
        m = JSON.parse(value) as RealtimeMessage;
      } catch {
        return;
      }
      if (m.type !== 'incident.created' && m.type !== 'incident.updated') return;
      await syncTicket(m.payload).catch((err) => log.error('ticket sync failed', { incident: m.payload.id, err }));
    },
  });
}
