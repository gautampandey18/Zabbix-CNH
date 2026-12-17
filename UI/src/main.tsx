import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { makeStore } from '@/store/store';

const store = makeStore();
// Dev builds only: lets end-to-end tests and the browser console inspect state. Stripped from production builds.
if (import.meta.env.DEV) (window as unknown as { __ZCNH_STORE__: typeof store }).__ZCNH_STORE__ = store;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App store={store} />
  </StrictMode>,
);
