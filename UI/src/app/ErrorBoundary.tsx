import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Box } from '@mui/material';
import { ErrorState } from '@/design-system/ErrorState';

interface State {
  error: Error | null;
}

/** Last-resort boundary: keeps a render bug in one screen from blanking the portal. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Hook point for Azure Application Insights: appInsights.trackException({ exception: error, properties: info })
    console.error('UI error', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <Box sx={{ p: 4, maxWidth: 720, mx: 'auto' }}>
          <ErrorState
            title="Unexpected error"
            message={this.state.error.message}
            onRetry={() => window.location.reload()}
            retryLabel="Reload"
          />
        </Box>
      );
    }
    return this.props.children;
  }
}
