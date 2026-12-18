import { priorityOf, ticketAction, type Ticket } from '../src/itsm';

const ticket = (state: string): Ticket => ({ number: 'INC10001', correlationId: 'INC-1001', state, priority: 'P2' });

describe('ITSM connector', () => {
  it('opens a ticket only for severe, unresolved incidents', () => {
    expect(ticketAction({ severity: 4, status: 'open' }, undefined, 4)).toEqual({
      kind: 'create',
      state: 'New',
      priority: 'P2',
    });
    expect(ticketAction({ severity: 3, status: 'open' }, undefined, 4)).toBe(null);
    expect(ticketAction({ severity: 5, status: 'resolved' }, undefined, 4)).toBe(null);
  });

  it('follows incident status and is a no-op once in sync (no publish loop)', () => {
    expect(ticketAction({ severity: 4, status: 'resolved' }, ticket('New'), 4)).toEqual({
      kind: 'update',
      state: 'Resolved',
      number: 'INC10001',
    });
    expect(ticketAction({ severity: 4, status: 'investigating' }, ticket('In Progress'), 4)).toBe(null);
  });

  it('maps severity to priority', () => {
    expect([5, 4, 3, 2, 0].map(priorityOf)).toEqual(['P1', 'P2', 'P3', 'P4', 'P4']);
  });
});
