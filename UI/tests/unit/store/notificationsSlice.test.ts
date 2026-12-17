import reducer, {
  allNotificationsRead,
  notificationAdded,
  notificationsLoaded,
  notificationsReset,
} from '@/store/notificationsSlice';
import type { NotificationItem } from '@zabbix-cnh/contracts';

const item = (id: string, at: string): NotificationItem => ({
  id,
  kind: 'problem',
  severity: 4,
  title: id,
  subtitle: '',
  at,
  target: { type: 'host', id: 'h' },
});

describe('notificationsSlice', () => {
  it('merges by id, newest first, and tracks read state', () => {
    let s = reducer(
      undefined,
      notificationsLoaded([item('a', '2026-01-01T10:00:00Z'), item('b', '2026-01-01T09:00:00Z')]),
    );
    s = reducer(s, notificationAdded(item('c', '2026-01-01T11:00:00Z')));
    s = reducer(s, notificationAdded(item('a', '2026-01-01T10:00:00Z')));
    expect(s.items.map((n) => n.id)).toEqual(['c', 'a', 'b']);
    s = reducer(s, allNotificationsRead());
    expect([...s.readIds].sort()).toEqual(['a', 'b', 'c']);
  });

  it('resets on tenant switch with that tenant’s read ids', () => {
    let s = reducer(undefined, notificationsLoaded([item('a', '2026-01-01T10:00:00Z')]));
    s = reducer(s, notificationsReset(['x']));
    expect(s).toEqual({ items: [], readIds: ['x'] });
  });
});
