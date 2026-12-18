import { config } from '@zabbix-cnh/server-common';
import type http from 'node:http';

/*
 * Mock ITSM tool (local development) – a generic ticket REST API, ServiceNow-like:
 *   GET   /itsm/api/tickets[?correlationId=INC-1001]
 *   POST  /itsm/api/tickets          {correlationId, title, description, priority, state}
 *   PATCH /itsm/api/tickets/:number  {state, note}
 * Every call needs the API token (ITSM_API_TOKEN). Tickets live in memory (gone on restart); the portal's
 * Integrations page lists the newest ones per tenant.
 */
export interface MockTicket {
  number: string;
  correlationId: string;
  title: string;
  description: string;
  priority: string;
  state: string;
  notes: Array<{ at: string; text: string }>;
  createdAt: string;
  updatedAt: string;
}

export const ITSM_PATH = '/itsm/api/tickets';
const tickets = new Map<string, MockTicket>();
let seq = 10_000;

function send(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
}

export async function handleItsm(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (req.headers.authorization !== `Bearer ${config.itsm.token}`) return send(res, 401, { error: 'Not authorized' });

  let body: Record<string, string> = {};
  if (req.method === 'POST' || req.method === 'PATCH') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    try {
      body = JSON.parse(raw || '{}');
    } catch {
      return send(res, 400, { error: 'Invalid JSON' });
    }
  }
  const number = decodeURIComponent(url.pathname.slice(ITSM_PATH.length + 1));
  const now = new Date().toISOString();

  if (req.method === 'GET' && !number) {
    const cid = url.searchParams.get('correlationId');
    return send(
      res,
      200,
      [...tickets.values()].filter((t) => !cid || t.correlationId === cid),
    );
  }
  if (req.method === 'POST' && !number) {
    if (!body.correlationId || !body.title) return send(res, 400, { error: 'correlationId and title are required' });
    const t: MockTicket = {
      number: `INC${++seq}`,
      correlationId: body.correlationId,
      title: body.title,
      description: body.description ?? '',
      priority: body.priority ?? 'P3',
      state: body.state ?? 'New',
      notes: [],
      createdAt: now,
      updatedAt: now,
    };
    tickets.set(t.number, t);
    return send(res, 201, t);
  }
  const t = tickets.get(number);
  if (!t) return send(res, 404, { error: `Ticket ${number} not found` });
  if (req.method === 'GET') return send(res, 200, t);
  if (req.method === 'PATCH') {
    if (body.state) t.state = body.state;
    if (body.note) t.notes.push({ at: now, text: body.note });
    t.updatedAt = now;
    return send(res, 200, t);
  }
  send(res, 405, { error: 'Method not allowed' });
}
