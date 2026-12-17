import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockFetch, renderWithProviders } from '@tests/utils/renderWithProviders';
import { NotificationsBell } from '@/layout/NotificationsBell';
import { notificationAdded } from '@/store/notificationsSlice';
import type { NotificationItem } from '@zabbix-cnh/contracts';

afterEach(() => jest.restoreAllMocks());

const items: NotificationItem[] = [
  {
    id: 'problem:1',
    kind: 'problem',
    severity: 5,
    title: 'Disaster: MSSQL deadlocks',
    subtitle: 'erp-db-01',
    at: '2026-12-15T10:00:00Z',
    target: { type: 'host', id: 'erp-db-01' },
  },
  {
    id: 'incident:INC-1',
    kind: 'incident',
    severity: 4,
    title: 'Incident INC-1 opened by the correlation engine',
    subtitle: 'WAN loss',
    at: '2026-12-15T09:00:00Z',
    target: { type: 'incident', id: 'INC-1' },
  },
];

describe('NotificationsBell', () => {
  it('shows the unread count, lists items and marks all as read (remembered per tenant)', async () => {
    mockFetch({ 'GET /api/notifications': items });
    const { store } = renderWithProviders(<NotificationsBell />);
    expect(await screen.findByRole('button', { name: 'Notifications, 2 unread' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Notifications/ }));
    expect(screen.getByText('Disaster: MSSQL deadlocks')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mark all as read' })).toBeDisabled());
    expect(JSON.parse(window.localStorage.getItem('zabbix-cnh.notificationsRead.t1') ?? '[]')).toEqual([
      'problem:1',
      'incident:INC-1',
    ]);

    // A live event raises the count again.
    store.dispatch(notificationAdded({ ...items[0], id: 'problem:2', at: '2026-12-15T11:00:00Z' }));
    expect(await screen.findByRole('button', { name: 'Notifications, 1 unread', hidden: true })).toBeInTheDocument();
  });

  it('says when there is nothing new', async () => {
    mockFetch({ 'GET /api/notifications': [] });
    renderWithProviders(<NotificationsBell />);
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications' }));
    expect(screen.getByText('You’re all caught up.')).toBeInTheDocument();
  });
});
