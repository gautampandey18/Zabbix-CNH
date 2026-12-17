import { useMemo } from 'react';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { BrowserRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { AppAuthProvider } from '@/auth/AuthProvider';
import { RequireAuth } from '@/auth/RequireAuth';
import { SessionGate } from '@/layout/SessionGate';
import { AppRoutes } from '@/app/routes/AppRoutes';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { makeStore, type AppStore } from '@/store/store';
import { useAppSelector } from '@/store/hooks';
import { buildTheme } from '@/theme/theme';

function ThemedApp() {
  const mode = useAppSelector((s) => s.ui.themeMode);
  const theme = useMemo(() => buildTheme(mode), [mode]);
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ErrorBoundary>
        <AppAuthProvider>
          <RequireAuth>
            <SessionGate>
              <AppRoutes />
            </SessionGate>
          </RequireAuth>
        </AppAuthProvider>
      </ErrorBoundary>
    </ThemeProvider>
  );
}

export function App({ store = makeStore() }: { store?: AppStore }) {
  return (
    <Provider store={store}>
      <BrowserRouter>
        <ThemedApp />
      </BrowserRouter>
    </Provider>
  );
}
