import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { TimeRange } from '@/types/domain';
import { UI } from '@/constants';
import type { PaletteMode } from '@mui/material';

export type RealtimeStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';

export interface Toast {
  id: number;
  severity: 'success' | 'info' | 'warning' | 'error';
  message: string;
}

export interface UiState {
  themeMode: PaletteMode;
  navOpen: boolean;
  timeRange: TimeRange;
  realtimeStatus: RealtimeStatus;
  toasts: Toast[];
  /** The API rejected the token – the session-expired dialog is shown. */
  sessionExpired: boolean;
  /** Developer tools: fail the next API request with 503 to show error states. */
  failNextRequest: boolean;
}

const initialState: UiState = {
  themeMode: 'light',
  /** Phone / tablet navigation drawer (the desktop sidebar is always visible). */
  navOpen: false,
  timeRange: UI.DEFAULT_TIME_RANGE,
  realtimeStatus: 'idle',
  toasts: [],
  sessionExpired: false,
  failNextRequest: false,
};

let toastSeq = 0;

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    themeToggled(state) {
      state.themeMode = state.themeMode === 'light' ? 'dark' : 'light';
    },
    navToggled(state) {
      state.navOpen = !state.navOpen;
    },
    timeRangeChanged(state, action: PayloadAction<TimeRange>) {
      state.timeRange = action.payload;
    },
    realtimeStatusChanged(state, action: PayloadAction<RealtimeStatus>) {
      state.realtimeStatus = action.payload;
    },
    toastShown: {
      reducer(state, action: PayloadAction<Toast>) {
        state.toasts.push(action.payload);
        // A burst of live alerts must not queue minutes of toasts: keep the newest few (the bell keeps them all).
        if (state.toasts.length > UI.TOAST_QUEUE_MAX) state.toasts.splice(0, state.toasts.length - UI.TOAST_QUEUE_MAX);
      },
      prepare(severity: Toast['severity'], message: string) {
        return { payload: { id: ++toastSeq, severity, message } };
      },
    },
    toastDismissed(state, action: PayloadAction<number>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
    navOpenSet(state, action: PayloadAction<boolean>) {
      state.navOpen = action.payload;
    },
    sessionExpiredSet(state, action: PayloadAction<boolean>) {
      state.sessionExpired = action.payload;
    },
    failNextRequestSet(state, action: PayloadAction<boolean>) {
      state.failNextRequest = action.payload;
    },
  },
});

export const {
  themeToggled,
  navToggled,
  navOpenSet,
  timeRangeChanged,
  realtimeStatusChanged,
  toastShown,
  toastDismissed,
  sessionExpiredSet,
  failNextRequestSet,
} = uiSlice.actions;
export default uiSlice.reducer;
