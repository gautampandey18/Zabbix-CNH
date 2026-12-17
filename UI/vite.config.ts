import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Ports – keep in sync with UI/src/constants/app.constants.ts and docs/08-development/PROJECT_STRUCTURE.md. */
const PORTS = { UI: 3000, API: 6200, WS_GATEWAY: 6300, MOCK_API: 6201 } as const;

export default defineConfig(({ mode }) => {
  // "mock" → UI/mock-server (no backend); every other mode → the real API + WebSocket gateway.
  const mock = mode === 'mock';
  const apiTarget = process.env.API_PROXY_TARGET ?? `http://localhost:${mock ? PORTS.MOCK_API : PORTS.API}`;
  const wsTarget = process.env.WS_PROXY_TARGET ?? `ws://localhost:${mock ? PORTS.MOCK_API : PORTS.WS_GATEWAY}`;

  return {
    plugins: [react()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: PORTS.UI,
      strictPort: true,
      proxy: {
        '/api': { target: apiTarget, changeOrigin: true },
        '/ws': { target: wsTarget, ws: true },
      },
    },
    preview: { port: PORTS.UI, strictPort: true },
    build: {
      sourcemap: true,
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          // Long-term cacheable vendor chunks; feature screens are split by React.lazy.
          manualChunks: {
            echarts: ['echarts'],
            mui: ['@mui/material', '@mui/icons-material'],
            vendor: ['react', 'react-dom', 'react-router-dom', '@reduxjs/toolkit', 'react-redux'],
            auth: ['oidc-client-ts', 'react-oidc-context'],
          },
        },
      },
    },
  };
});
