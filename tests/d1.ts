import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

/** Kleine D1-Datenbank im Speicher, mit den echten Migrationen */
export function d1() {
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite'), db = new DatabaseSync(':memory:');
  for (const f of readdirSync('migrations').sort()) db.exec(readFileSync(`migrations/${f}`, 'utf8'));
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  return { raw: db, prepare: (sql: string) => stmt(sql), batch: async (l: { run(): Promise<unknown> }[]) => { const o = []; for (const s of l) o.push(await s.run()); return o; } };
}
