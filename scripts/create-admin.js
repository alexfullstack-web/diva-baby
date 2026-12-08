// Cria um usuário do painel (ou troca a senha de um existente). Não existe cadastro público de administradores.
// Uso: npm run create-admin -- email@loja.com.br "Nome" "SenhaForte123" [admin|equipe]
import '../server/env.js';
import bcrypt from 'bcryptjs';
import { migrate } from '../server/db/migrate.js';
import { query, closeDb } from '../server/db/client.js';

const [email, name, password, role = 'admin'] = process.argv.slice(2);
if (!email || !name || !password || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
  console.error('Uso: npm run create-admin -- email "Nome" "senha com 8+ caracteres, letras e números" [admin|equipe]');
  process.exit(1);
}
await migrate({ log: () => {} });
await query(
  `INSERT INTO users (email, name, password_hash, role) VALUES ($1,$2,$3,$4)
   ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash, role = EXCLUDED.role, active = TRUE`,
  [email.toLowerCase(), name, await bcrypt.hash(password, 12), role === 'equipe' ? 'equipe' : 'admin']);
console.log(`✓ Usuário ${email} pronto (${role}).`);
console.log('Para desativar a usuária de demonstração: UPDATE users SET active = FALSE WHERE email = \'demo@divababy.local\';');
await closeDb();
process.exit(0);
