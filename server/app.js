import express from 'express';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { migrate } from './db/migrate.js';
import { query } from './db/client.js';
import { seed } from './db/seed.js';
import { securityHeaders, rateLimit, errorHandler } from './middlewares/security.js';
import { sameOrigin } from './middlewares/auth.js';
import storeRoutes from './modules/store.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import adminRoutes from './modules/admin.routes.js';
import { getProduct } from './modules/products/products.service.js';
import { getSettings } from './modules/settings/settings.service.js';
import { DIST_DIR, UPLOAD_DIR } from './paths.js';

let ready = null;
/** Na primeira requisição: aplica migrações e, se o banco estiver vazio, cria os dados de demonstração. */
export function initDatabase() {
  ready ??= (async () => {
    await migrate({ log: () => {} });
    const { rows } = await query('SELECT COUNT(*)::int AS n FROM categories');
    if (rows[0].n === 0 && process.env.AUTO_SEED !== 'false') await seed();
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Metadados (SEO + Open Graph) de cada produto, gerados no servidor para o link ficar bonito no WhatsApp/Instagram */
async function renderWithMeta(req, res, next) {
  try {
    const file = path.join(DIST_DIR, 'index.html');
    if (!fs.existsSync(file)) return next();
    let html = fs.readFileSync(file, 'utf8');
    const m = /^\/produto\/([a-z0-9-]+)/.exec(req.path);
    if (m) {
      await initDatabase();
      const p = await getProduct({ slug: m[1] });
      if (p) {
        const s = await getSettings();
        const origin = `${req.protocol}://${req.get('host')}`;
        const img = p.images.find((i) => !i.color)?.url || p.images[0]?.url || '/og-image.png';
        const title = `${p.name} · ${s.store.name}`;
        const desc = `${p.description.slice(0, 150)}${p.description.length > 150 ? '…' : ''}`;
        html = html
          .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
          .replace(/(<meta name="description" content=")[^"]*/, `$1${esc(desc)}`)
          .replace(/(<meta property="og:title" content=")[^"]*/, `$1${esc(title)}`)
          .replace(/(<meta property="og:description" content=")[^"]*/, `$1${esc(desc)}`)
          .replace(/(<meta property="og:image" content=")[^"]*/, `$1${esc(origin + img)}`)
          .replace(/(<meta property="og:url" content=")[^"]*/, `$1${esc(origin + req.path)}`)
          .replace(/(<meta property="og:type" content=")[^"]*/, '$1product');
      }
    } else {
      const origin = `${req.protocol}://${req.get('host')}`;
      html = html.replace(/(<meta property="og:image" content=")\/?/, `$1${origin}/`).replace(/(<meta property="og:url" content=")[^"]*/, `$1${esc(origin + req.path)}`);
    }
    res.set('Cache-Control', 'no-cache').type('html').send(html);
  } catch (e) {
    next(e);
  }
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeaders);
  app.use(express.json({ limit: '7mb' }));
  app.use(cookieParser());

  app.use('/api', sameOrigin, rateLimit({ windowMs: 15 * 60e3, max: 600 }));
  app.use('/api', async (req, res, next) => {
    try { await initDatabase(); next(); } catch (e) { next(e); }
  });
  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', storeRoutes);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));

  app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', fallthrough: false }));

  if (fs.existsSync(DIST_DIR)) {
    app.get(['/', '/produto/:slug'], renderWithMeta);
    app.use(express.static(DIST_DIR, { index: false, setHeaders: (res, p) => {
      if (p.includes(`${path.sep}assets${path.sep}`)) res.set('Cache-Control', 'public, max-age=31536000, immutable');
      else res.set('Cache-Control', 'public, max-age=3600');
    } }));
    app.get('/{*splat}', renderWithMeta);
  }

  app.use(errorHandler);
  return app;
}
