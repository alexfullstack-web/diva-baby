import './env.js';
import { createApp, initDatabase } from './app.js';
import { getDb, closeDb } from './db/client.js';

const port = Number(process.env.PORT || 3001);
await initDatabase();
const db = await getDb();
const server = createApp().listen(port, () => {
  console.log(`\n🦋 Diva Baby — API em http://localhost:${port}  (banco: ${db.kind === 'pglite' ? 'PGlite embutido' : 'PostgreSQL'})`);
  if (process.env.NODE_ENV !== 'production') {
    console.log('   Loja:   http://localhost:5173');
    console.log('   Painel: http://localhost:5173/admin  →  demo@divababy.local / Demo@2026\n');
  }
});

// Desligamento limpo (Ctrl+C): fecha o banco direito, sem pular números de pedido
let closing = false;
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    if (closing) return;
    closing = true;
    server.close();
    await closeDb().catch(() => {});
    process.exit(0);
  });
}
