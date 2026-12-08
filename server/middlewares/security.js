import { HttpError } from '../utils/http.js';

/** Cabeçalhos de segurança básicos */
export function securityHeaders(req, res, next) {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  });
  if (process.env.NODE_ENV === 'production') {
    res.set('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
  next();
}

/**
 * Limite de requisições por IP (janela fixa, em memória).
 * Em produção com várias instâncias, troque por um store compartilhado (Redis/Upstash).
 */
export function rateLimit({ windowMs, max, message = 'Muitas requisições. Aguarde um pouco e tente de novo.' }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (now - v.start > windowMs) hits.delete(k);
  }, windowMs).unref();
  const limiter = (req, res, next) => {
    const key = req.ip || 'anon';
    const now = Date.now();
    let rec = hits.get(key);
    if (!rec || now - rec.start > windowMs) {
      rec = { start: now, count: 0 };
      hits.set(key, rec);
    }
    rec.count += 1;
    res.set('RateLimit-Remaining', String(Math.max(0, max - rec.count)));
    if (rec.count > max) return next(new HttpError(429, message));
    next();
  };
  limiter.reset = (req) => hits.delete(req.ip || 'anon');
  return limiter;
}

/** Tratamento central de erros: mensagens claras e nada de detalhes internos vazando */
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Arquivo muito grande.' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido.' });
  if (err?.code === '23505') return res.status(409).json({ error: 'Registro duplicado.' });
  console.error(err);
  res.status(500).json({ error: 'Erro interno. Tente novamente.' });
}
