// Migrações versionadas: aplica, em ordem, os arquivos de server/db/migrations
// que ainda não estão na tabela schema_migrations. Cada arquivo roda numa transação.
// Uso: npm run db:migrate
import '../env.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getDb, closeDb } from './client.js';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

export async function migrate({ log = console.log } = {}) {
  const db = await getDb();
  await db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  const { rows } = await db.query('SELECT version FROM schema_migrations');
  const done = new Set(rows.map((r) => r.version));
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
  const applied = [];
  for (const file of files) {
    const version = file.replace(/\.sql$/, '');
    if (done.has(version)) continue;
    const sql = fs.readFileSync(path.join(DIR, file), 'utf8');
    await db.transaction(async (t) => {
      // executa o arquivo inteiro (vários comandos) e registra a versão
      await t.exec(sql);
      await t.query('INSERT INTO schema_migrations (version) VALUES ($1)', [version]);
    });
    applied.push(version);
    log(`✓ migração aplicada: ${version}`);
  }
  if (!applied.length) log('Banco já está atualizado.');
  return applied;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await migrate();
  await closeDb();
  process.exit(0);
}
