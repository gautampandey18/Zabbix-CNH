import { combineReducers, configureStore, createListenerMiddleware } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import tenantReducer, { TENANT_STORAGE_KEY, tenantChanged, tenantsLoaded } from '@/store/tenantSlice';
import uiReducer, { themeToggled } from '@/store/uiSlice';
import notificationsReducer, {
  allNotificationsRead,
  loadReadIds,
  notificationRead,
  notificationsReset,
  readKey,
} from '@/store/notificationsSlice';
import { api } from '@/services/api/api';
import { sessionApi } from '@/services/api/sessionApi';
import { STORAGE_KEYS } from '@/constants';

const rootReducer = combineReducers({
  tenant: tenantReducer,
  ui: uiReducer,
  notifications: notificationsReducer,
  [api.reducerPath]: api.reducer,
  [sessionApi.reducerPath]: sessionApi.reducer,
});

export type RootState = ReturnType<typeof rootReducer>;

const listener = createListenerMiddleware();

// Tenant isolation: wipe every tenant-scoped cache entry on switch and remember the choice.
listener.startListening({
  actionCreator: tenantChanged,
  effect: (action, { dispatch }) => {
    dispatch(api.util.resetApiState());
    dispatch(notificationsReset(loadReadIds(action.payload)));
    try {
      window.localStorage.setItem(TENANT_STORAGE_KEY, action.payload);
    } catch {
      /* private mode */
    }
  },
});

listener.startListening({
  actionCreator: tenantsLoaded,
  effect: (_a, { getState, dispatch }) => {
    const id = (getState() as RootState).tenant.activeTenantId;
    if (id) {
      dispatch(notificationsReset(loadReadIds(id)));
      try {
        window.localStorage.setItem(TENANT_STORAGE_KEY, id);
      } catch {
        /* ignore */
      }
    }
  },
});

listener.startListening({
  actionCreator: themeToggled,
  effect: (_a, { getState }) => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.THEME, (getState() as RootState).ui.themeMode);
    } catch {
      /* ignore */
    }
  },
});

// Remember which notifications were read (per tenant).
listener.startListening({
  predicate: (action) => notificationRead.match(action) || allNotificationsRead.match(action),
  effect: (_a, { getState }) => {
    const state = getState() as RootState;
    const id = state.tenant.activeTenantId;
    if (!id) return;
    try {
      window.localStorage.setItem(readKey(id), JSON.stringify(state.notifications.readIds));
    } catch {
      /* ignore */
    }
  },
});

function loadPreloadedUi(): Partial<RootState> | undefined {
  try {
    const mode = window.localStorage.getItem(STORAGE_KEYS.THEME);
    if (mode === 'dark' || mode === 'light') {
      return { ui: { ...uiReducer(undefined, { type: '@@init' }), themeMode: mode } };
    }
  } catch {
    /* ignore */
  }
  return undefined;
}

export function makeStore(preloadedState?: Partial<RootState>) {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: preloadedState ?? loadPreloadedUi(),
    middleware: (gDM) =>
      gDM({ serializableCheck: { ignoredActions: [] } })
        .prepend(listener.middleware)
        .concat(api.middleware, sessionApi.middleware),
  });
  setupListeners(store.dispatch);
  return store;
}

export type AppStore = ReturnType<typeof makeStore>;
export type AppDispatch = AppStore['dispatch'];
