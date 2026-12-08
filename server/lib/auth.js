// Login do painel: senha com bcrypt + sessão em cookie httpOnly assinado (JWT/HS256).
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';

const COOKIE = 'divababy_session';
const MAX_AGE_S = 60 * 60 * 12; // 12 horas

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Defina SESSION_SECRET (mínimo 32 caracteres) no ambiente de produção.');
    }
    return new TextEncoder().encode('dev-only-secret-troque-isto-em-producao-0123456789');
  }
  return new TextEncoder().encode(s);
}

export const hashPassword = (pw) => bcrypt.hash(pw, 12);
export const checkPassword = (pw, hash) => bcrypt.compare(pw, hash);

export async function setSession(res, user) {
  const token = await new SignJWT({ sub: String(user.id), name: user.name, email: user.email })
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

export function clearSession(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

export async function requireAdmin(req, res, next) {
  const token = req.cookies?.[COOKIE];
  if (!token) return res.status(401).json({ error: 'Faça login para continuar.' });
  try {
    const { payload } = await jwtVerify(token, secret());
    req.admin = { id: Number(payload.sub), name: payload.name, email: payload.email };
    next();
  } catch {
    clearSession(res);
    res.status(401).json({ error: 'Sessão expirada. Faça login novamente.' });
  }
}

// Limite simples de tentativas de login por IP (em memória).
const attempts = new Map();
export function loginRateLimit(req, res, next) {
  const ip = req.ip || 'x';
  const now = Date.now();
  const rec = attempts.get(ip) || { count: 0, first: now };
  if (now - rec.first > 15 * 60 * 1000) {
    rec.count = 0;
    rec.first = now;
  }
  rec.count += 1;
  attempts.set(ip, rec);
  if (rec.count > 10) {
    return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
  }
  next();
}
export function resetLoginAttempts(req) {
  attempts.delete(req.ip || 'x');
}
