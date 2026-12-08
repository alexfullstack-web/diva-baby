// Sessão do painel: JWT (HS256) em cookie httpOnly + conferência do usuário no banco a cada requisição.
import { SignJWT, jwtVerify } from 'jose';
import { query } from '../db/client.js';
import { HttpError } from '../utils/http.js';

export const COOKIE = 'divababy_admin';
const MAX_AGE_S = 60 * 60 * 10; // 10 horas

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SESSION_SECRET ausente ou curta (mínimo 32 caracteres).');
    }
    return new TextEncoder().encode('somente-desenvolvimento-troque-em-producao-000000');
  }
  return new TextEncoder().encode(s);
}

export async function startSession(res, user) {
  const token = await new SignJWT({ sub: String(user.id), role: user.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_S}s`)
    .sign(secret());
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: MAX_AGE_S * 1000,
    path: '/',
  });
}

export function endSession(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

/** Lê a sessão do cookie e confere o usuário no banco. Devolve { user } ou { reason }. */
export async function sessionUser(req, res) {
  const token = req.cookies?.[COOKIE];
  if (!token) return { reason: 'Faça login para continuar.' };
  let payload;
  try {
    ({ payload } = await jwtVerify(token, secret()));
  } catch {
    endSession(res);
    return { reason: 'Sessão expirada. Faça login novamente.' };
  }
  const { rows } = await query('SELECT id, name, email, role, active FROM users WHERE id = $1', [Number(payload.sub)]);
  if (!rows[0] || !rows[0].active) {
    endSession(res);
    return { reason: 'Acesso não autorizado.' };
  }
  return { user: rows[0] };
}

/** Protege as rotas do painel. O usuário precisa existir e estar ativo no banco. */
export async function requireAuth(req, res, next) {
  try {
    const { user, reason } = await sessionUser(req, res);
    if (!user) throw new HttpError(401, reason);
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
}

/** Restringe a um papel (ex.: somente 'admin' altera configurações e usuários) */
export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : next(new HttpError(403, 'Seu usuário não tem permissão para isso.'));

/** Proteção extra contra CSRF: requisições que alteram dados precisam vir do próprio site */
export function sameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) return next(); // ferramentas sem navegador (testes, curl)
  try {
    const o = new URL(origin);
    const host = req.get('x-forwarded-host') || req.get('host');
    if (o.host === host) return next();
  } catch {
    /* origem inválida */
  }
  next(new HttpError(403, 'Origem não permitida.'));
}
