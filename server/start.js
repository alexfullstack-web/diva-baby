import './env.js';
import { createApp, initDatabase } from './app.js';
import { getDb } from './db.js';

const port = Number(process.env.PORT || 3001);

await initDatabase();
const db = await getDb();
createApp().listen(port, () => {
  console.log(`\n💗 Diva Baby — API rodando em http://localhost:${port}  (banco: ${db.kind})`);
  if (process.env.NODE_ENV !== 'production') {
    console.log('   Loja (dev):  http://localhost:5173');
    console.log('   Painel:      http://localhost:5173/admin  →  demo@divababy.local / Demo@2026\n');
  }
});
