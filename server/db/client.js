// Conexão com o banco.
// - DATABASE_URL definida → PostgreSQL (Supabase, Neon, Railway, local...).
// - Sem DATABASE_URL → PGlite: PostgreSQL embutido (WebAssembly) salvo em .data/,
//   para rodar a demonstração sem instalar banco. O SQL é o mesmo.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../paths.js';

let db = null;

async function connect() {
  if (db) return db;
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false },
      max: Number(process.env.DATABASE_POOL_MAX || 5),
    });
    db = {
      kind: 'postgres',
      query: (sql, params) => pool.query(sql, params),
      exec: (sql) => pool.query(sql),
      async transaction(fn) {
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          const r = await fn({ query: (s, p) => c.query(s, p), exec: (s) => c.query(s) });
          await c.query('COMMIT');
          return r;
        } catch (e) {
          await c.query('ROLLBACK');
          throw e;
        } finally {
          c.release();
        }
      },
      close: () => pool.end(),
    };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = process.env.PGLITE_DIR || path.join(ROOT, '.data', 'pglite');
    fs.mkdirSync(dir, { recursive: true });
    const lite = new PGlite(dir);
    await lite.waitReady;
    db = {
      kind: 'pglite',
      query: (sql, params) => lite.query(sql, params),
      exec: (sql) => lite.exec(sql),
      transaction: (fn) => lite.transaction((t) => fn({ query: (s, p) => t.query(s, p), exec: (s) => t.exec(s) })),
      close: () => lite.close(),
    };
  }
  return db;
}

export const getDb = connect;
export async function query(sql, params = []) {
  return (await connect()).query(sql, params);
}
export async function transaction(fn) {
  return (await connect()).transaction(fn);
}
export async function closeDb() {
  if (db) await db.close();
  db = null;
}
