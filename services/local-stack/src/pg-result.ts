import type { LocalQueryResult } from '@zabbix-cnh/server-common';

/**
 * PGlite result → the pg (node-postgres) shape the shared code expects.
 * pg: rowCount = rows returned (SELECT / RETURNING) or rows changed (INSERT / UPDATE / DELETE).
 * PGlite reports affectedRows = 0 for SELECT, so take whichever is larger.
 */
export function toPgResult(r: { rows: Record<string, unknown>[]; affectedRows?: number }): LocalQueryResult {
  return { rows: r.rows, rowCount: Math.max(r.rows.length, r.affectedRows ?? 0) };
}
