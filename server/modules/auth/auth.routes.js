import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { query, transaction } from '../../db/client.js';
import { parse, HttpError } from '../../utils/http.js';
import { loginSchema, forgotSchema, resetSchema } from '../../utils/schemas.js';
import { startSession, endSession, requireAuth, sessionUser } from '../../middlewares/auth.js';
import { rateLimit } from '../../middlewares/security.js';
import { audit } from '../../middlewares/audit.js';

const r = Router();
const loginLimit = rateLimit({ windowMs: 15 * 60e3, max: 10, message: 'Muitas tentativas de login. Aguarde 15 minutos.' });
const forgotLimit = rateLimit({ windowMs: 60 * 60e3, max: 5 });
// hash fixo para comparar mesmo quando o e-mail não existe (não revela quais e-mails existem)
const DUMMY = bcrypt.hashSync('nao-existe-0000', 10);

r.post('/login', loginLimit, async (req, res) => {
  const { email, password } = parse(loginSchema, req.body);
  const { rows } = await query('SELECT * FROM users WHERE email = $1', [email]);
  const user = rows[0];
  const ok = await bcrypt.compare(password, user?.password_hash || DUMMY);
  if (!user || !ok || !user.active) throw new HttpError(401, 'E-mail ou senha incorretos.');
  loginLimit.reset(req);
  await query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
  await startSession(res, user);
  req.user = user;
  await audit(req, 'login', 'usuario', user.id);
  res.json({ id: user.id, name: user.name, email: user.email, role: user.role });
});

r.post('/logout', (req, res) => {
  endSession(res);
  res.json({ ok: true });
});

/** Usado pelo painel ao abrir: responde 200 com user = null quando não há sessão */
r.get('/session', async (req, res) => {
  const { user } = await sessionUser(req, res);
  res.set('Cache-Control', 'no-store');
  res.json({ user: user ? { id: user.id, name: user.name, email: user.email, role: user.role } : null });
});

r.get('/me', requireAuth, (req, res) => {
  const { id, name, email, role } = req.user;
  res.json({ id, name, email, role });
});

/**
 * Recuperação de senha (preparada). Gera um token de uso único válido por 1 hora.
 * O envio do e-mail fica para quando houver um serviço (Resend, SendGrid...).
 * Em desenvolvimento, o link aparece no terminal do servidor.
 */
r.post('/forgot-password', forgotLimit, async (req, res) => {
  const { email } = parse(forgotSchema, req.body);
  const { rows } = await query('SELECT id FROM users WHERE email = $1 AND active', [email]);
  if (rows[0]) {
    const token = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    await query(`INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')`, [rows[0].id, hash]);
    const link = `${req.protocol}://${req.get('host')}/admin/redefinir-senha?token=${token}`;
    if (process.env.NODE_ENV !== 'production') console.log(`\n🔑 Link de redefinição de senha (dev): ${link}\n`);
    // TODO produção: enviar `link` por e-mail
  }
  res.json({ ok: true, message: 'Se o e-mail estiver cadastrado, enviaremos as instruções.' });
});

r.post('/reset-password', forgotLimit, async (req, res) => {
  const { token, password } = parse(resetSchema, req.body);
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  await transaction(async (t) => {
    const { rows } = await t.query(
      'SELECT * FROM password_resets WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() FOR UPDATE', [hash]);
    if (!rows[0]) throw new HttpError(400, 'Link inválido ou expirado. Peça um novo.');
    await t.query('UPDATE users SET password_hash = $2 WHERE id = $1', [rows[0].user_id, await bcrypt.hash(password, 12)]);
    await t.query('UPDATE password_resets SET used_at = now() WHERE id = $1', [rows[0].id]);
  });
  res.json({ ok: true, message: 'Senha alterada. Faça login com a nova senha.' });
});

export default r;
