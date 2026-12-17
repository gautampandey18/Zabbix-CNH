import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// Local dev: share the repo-root .env with the other services (containers / Azure inject real env vars).
try {
  process.loadEnvFile(path.join(repoRoot, '.env'));
} catch {
  /* no .env – fine */
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // Monorepo: trace dependencies from the repo root so the standalone build is complete.
  outputFileTracingRoot: repoRoot,
  // Workspace packages ship TypeScript source – let Next compile them.
  transpilePackages: ['@zabbix-cnh/contracts', '@zabbix-cnh/server-common', '@zabbix-cnh/aiops-core'],
  serverExternalPackages: ['kafkajs', 'pg'],
  poweredByHeader: false,
  // Dev only: keep every compiled API route in memory. By default Next unloads routes idle for 60 s and recompiles
  // them on the next request (seconds each), which made the portal stall now and then during development.
  onDemandEntries: { maxInactiveAge: 24 * 60 * 60 * 1000, pagesBufferLength: 100 },
  webpack: (config) => {
    // Workspace TS sources import siblings as "./x.js" (ESM style) – resolve those to .ts.
    config.resolve.extensionAlias = { '.js': ['.ts', '.tsx', '.js'] };
    return config;
  },
  async headers() {
    return [
      {
        source: '/api/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-store' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
    ];
  },
};

export default nextConfig;
