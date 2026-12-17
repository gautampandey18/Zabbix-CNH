/** Keys used in localStorage / sessionStorage (prefix avoids clashes with other apps on the domain). */
export const STORAGE_KEYS = {
  ACTIVE_TENANT: 'zabbix-cnh.activeTenant',
  THEME: 'zabbix-cnh.theme',
  RETURN_TO: 'zabbix-cnh.returnTo',
  /** + tenant id: notification ids the user has read. */
  NOTIFICATIONS_READ: 'zabbix-cnh.notificationsRead.',
  /** Local mock sign-in survives a page refresh (sessionStorage). */
  MOCK_SIGNED_IN: 'zabbix-cnh.mockSignedIn',
} as const;
