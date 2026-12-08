// Camada de banco de dados.
// - Com DATABASE_URL definida → usa Postgres de verdade (Supabase, Neon, Railway...).
// - Sem DATABASE_URL → usa PGlite (Postgres em WebAssembly, salvo na pasta ./.data).
//   Assim a demonstração roda em qualquer PC sem instalar banco nenhum.
// O SQL é o mesmo nos dois casos.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let impl = null;

async function init() {
  if (impl) return impl;
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false },
      max: Number(process.env.DATABASE_POOL_MAX || 5),
    });
    impl = {
      kind: 'postgres',
      query: (text, params) => pool.query(text, params),
      async tx(fn) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const out = await fn({ query: (t, p) => client.query(t, p) });
          await client.query('COMMIT');
          return out;
        } catch (e) {
          await client.query('ROLLBACK');
          throw e;
        } finally {
          client.release();
        }
      },
      exec: (sql) => pool.query(sql),
    };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = process.env.PGLITE_DIR || path.join(__dirname, '..', '.data', 'pglite');
    fs.mkdirSync(dir, { recursive: true });
    const db = new PGlite(dir);
    await db.waitReady;
    impl = {
      kind: 'pglite',
      query: (text, params) => db.query(text, params),
      tx: (fn) => db.transaction((t) => fn({ query: (q, p) => t.query(q, p) })),
      exec: (sql) => db.exec(sql),
    };
  }
  return impl;
}

export async function getDb() {
  return init();
}

export async function query(text, params = []) {
  const db = await init();
  return db.query(text, params);
}

export async function tx(fn) {
  const db = await init();
  return db.tx(fn);
}

export async function ensureSchema() {
  const db = await init();
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await db.exec(sql);
}
