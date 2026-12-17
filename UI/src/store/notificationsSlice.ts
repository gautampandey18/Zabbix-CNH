import { createSelector, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { NotificationItem } from '@zabbix-cnh/contracts';
import { STORAGE_KEYS, UI } from '@/constants';

/**
 * Notifications bell: recent items from GET /api/notifications merged with live WebSocket events.
 * Read state is kept per user and tenant in localStorage (see store listener).
 */
export interface NotificationsState {
  items: NotificationItem[];
  readIds: string[];
}

const initialState: NotificationsState = { items: [], readIds: [] };

const byNewest = (a: NotificationItem, b: NotificationItem) => b.at.localeCompare(a.at);

function merge(existing: NotificationItem[], incoming: NotificationItem[]): NotificationItem[] {
  const map = new Map(existing.map((n) => [n.id, n]));
  incoming.forEach((n) => map.set(n.id, n));
  return [...map.values()].sort(byNewest).slice(0, UI.NOTIFICATIONS_MAX);
}

export function readKey(tenantId: string) {
  return `${STORAGE_KEYS.NOTIFICATIONS_READ}${tenantId}`;
}

export function loadReadIds(tenantId: string): string[] {
  try {
    const raw = window.localStorage.getItem(readKey(tenantId));
    const ids = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const notificationsSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    notificationsLoaded(state, action: PayloadAction<NotificationItem[]>) {
      state.items = merge(state.items, action.payload);
    },
    notificationAdded(state, action: PayloadAction<NotificationItem>) {
      state.items = merge(state.items, [action.payload]);
    },
    notificationRead(state, action: PayloadAction<string>) {
      if (!state.readIds.includes(action.payload)) state.readIds.push(action.payload);
    },
    allNotificationsRead(state) {
      state.readIds = [...new Set([...state.readIds, ...state.items.map((n) => n.id)])].slice(-500);
    },
    /** Tenant switch: start from that tenant's read state. */
    notificationsReset(state, action: PayloadAction<string[]>) {
      state.items = [];
      state.readIds = action.payload;
    },
  },
});

export const { notificationsLoaded, notificationAdded, notificationRead, allNotificationsRead, notificationsReset } =
  notificationsSlice.actions;
export default notificationsSlice.reducer;

type WithNotifications = { notifications: NotificationsState };
export const selectNotifications = (s: WithNotifications) => s.notifications.items;
const selectReadIds = (s: WithNotifications) => s.notifications.readIds;
export const selectReadSet = createSelector([selectReadIds], (ids) => new Set(ids));
export const selectUnreadCount = createSelector(
  [selectNotifications, selectReadSet],
  (items, read) => items.filter((n) => !read.has(n.id)).length,
);
