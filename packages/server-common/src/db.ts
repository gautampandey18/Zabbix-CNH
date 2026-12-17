import { AsyncLocalStorage } from 'node:async_hooks';
import pg from 'pg';
import { config } from './config.js';
import { AsyncLock, isLocalRuntime, localRuntime } from './runtime.js';

let pool: pg.Pool | null = null;

/** Marks code running inside withTx() in local mode, so a nested db().query() reuses the held connection. */
const inLocalTx = new AsyncLocalStorage<true>();

/**
 * Embedded-database adapter with the subset of pg.Pool the code uses (query / connect / end).
 * A lock serialises access because PGlite has a single connection: a transaction holds it until release().
 */
function localPool(): pg.Pool {
  const lock = ((globalThis as { __zabbixCnhDbLock?: AsyncLock }).__zabbixCnhDbLock ??= new AsyncLock());
  const raw = (text: string, params?: unknown[]) => localRuntime().db.query(text, params);
  const adapter = {
    async query(text: string, params?: unknown[]) {
      if (inLocalTx.getStore()) return raw(text, params); // same transaction – the lock is already ours
      const release = await lock.acquire();
      try {
        return await raw(text, params);
      } finally {
        release();
      }
    },
    async connect() {
      const release = await lock.acquire();
      return { query: (text: string, params?: unknown[]) => raw(text, params), release };
    },
    async end() {
      /* owned by the local stack */
    },
  };
  return adapter as unknown as pg.Pool;
}

/** One pool per process. Azure Database for PostgreSQL requires SSL – set ?sslmode=require in DATABASE_URL. */
export function db(): pg.Pool {
  if (isLocalRuntime()) return localPool();
  pool ??= new pg.Pool({ connectionString: config.databaseUrl, max: Number(process.env.PG_POOL_MAX ?? 10) });
  return pool;
}

export async function withTx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await db().connect();
  try {
    await client.query('BEGIN');
    const out = isLocalRuntime() ? await inLocalTx.run(true, () => fn(client)) : await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}
