import { toPgResult } from '../src/pg-result';

/* Result shapes as returned by PGlite 0.2 (verified against the running local stack). */
describe('toPgResult (PGlite → pg semantics)', () => {
  it('counts returned rows for SELECT (PGlite reports affectedRows = 0)', () => {
    expect(toPgResult({ rows: [{ '?column?': 1 }], affectedRows: 0 }).rowCount).toBe(1);
  });

  it('counts changed rows for INSERT / UPDATE without RETURNING', () => {
    expect(toPgResult({ rows: [], affectedRows: 3 }).rowCount).toBe(3);
    expect(toPgResult({ rows: [], affectedRows: 0 }).rowCount).toBe(0); // ON CONFLICT DO NOTHING hit
  });

  it('handles a missing affectedRows', () => {
    expect(toPgResult({ rows: [{ a: 1 }, { a: 2 }] })).toEqual({ rows: [{ a: 1 }, { a: 2 }], rowCount: 2 });
  });
});
