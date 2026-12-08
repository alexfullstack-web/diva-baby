import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import { query, tx } from '../db.js';
import {
  requireAdmin, checkPassword, setSession, clearSession, loginRateLimit, resetLoginAttempts,
} from '../lib/auth.js';
import { getSettings, saveSettings } from '../lib/settings.js';
import { listProducts, getProduct, slugify } from '../lib/products.js';
import { changeStatus, getOrderWithItems, OrderError } from '../lib/orders.js';
import { productSchema, validate } from '../lib/validation.js';
import { DEDUCTED_STATUSES, ORDER_STATUSES } from '../lib/defaults.js';
import { UPLOAD_DIR } from '../paths.js';

const r = Router();

/* ---------- Login ---------- */
const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });

r.post('/login', loginRateLimit, async (req, res) => {
  const v = validate(loginSchema, req.body);
  if (v.error) return res.status(400).json({ error: 'Informe e-mail e senha.' });
  const { rows } = await query('SELECT * FROM admin_users WHERE email = $1', [v.data.email]);
  const user = rows[0];
  // compara mesmo sem usuário, para não revelar quais e-mails existem
  const ok = await checkPassword(v.data.password, user?.password_hash || '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva');
  if (!user || !ok) return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
  resetLoginAttempts(req);
  await setSession(res, user);
  res.json({ id: user.id, name: user.name, email: user.email });
});

r.post('/logout', (req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

r.use(requireAdmin);
r.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

r.get('/me', (req, res) => res.json(req.admin));

/* ---------- Painel inicial ---------- */
const TZ_OFFSET_H = -3; // Piauí (America/Fortaleza), sem horário de verão
function localStart(d, unit) {
  const local = new Date(d.getTime() + TZ_OFFSET_H * 3600e3);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const day = unit === 'month' ? 1 : local.getUTCDate();
  return new Date(Date.UTC(y, m, day) - TZ_OFFSET_H * 3600e3);
}

r.get('/dashboard', async (req, res) => {
  const now = new Date();
  const today = localStart(now, 'day');
  const month = localStart(now, 'month');
  const settings = await getSettings();
  const ded = DEDUCTED_STATUSES;

  const agg = async (from) => {
    const { rows } = await query(
      `SELECT COUNT(*) FILTER (WHERE status <> 'cancelado') AS orders,
              COALESCE(SUM(total_cents) FILTER (WHERE status = ANY($2::text[])),0) AS sold_cents,
              COUNT(*) FILTER (WHERE status = 'novo') AS pending
       FROM orders WHERE created_at >= $1`,
      [from.toISOString(), ded]
    );
    return { orders: Number(rows[0].orders), soldCents: Number(rows[0].sold_cents), pending: Number(rows[0].pending) };
  };

  const fourteen = new Date(today.getTime() - 13 * 864e5);
  const { rows: daily } = await query(
    `SELECT created_at, total_cents FROM orders WHERE created_at >= $1 AND status = ANY($2::text[])`,
    [fourteen.toISOString(), ded]
  );
  const days = [];
  for (let i = 0; i < 14; i++) {
    const start = new Date(fourteen.getTime() + i * 864e5);
    const end = new Date(start.getTime() + 864e5);
    const local = new Date(start.getTime() + TZ_OFFSET_H * 3600e3 + 12 * 3600e3);
    days.push({
      date: local.toISOString().slice(0, 10),
      cents: daily.filter((o) => new Date(o.created_at) >= start && new Date(o.created_at) < end)
        .reduce((s, o) => s + o.total_cents, 0),
    });
  }

  const { rows: top } = await query(
    `SELECT oi.product_id, oi.product_name, SUM(oi.qty) AS qty, SUM(oi.qty * oi.unit_price_cents) AS cents
     FROM order_items oi JOIN orders o ON o.id = oi.order_id
     WHERE o.status = ANY($1::text[]) AND o.created_at >= $2
     GROUP BY oi.product_id, oi.product_name ORDER BY qty DESC LIMIT 5`,
    [ded, month.toISOString()]
  );
  const { rows: low } = await query(
    `SELECT s.product_id, p.name, s.size, s.color, s.qty FROM stock s JOIN products p ON p.id = s.product_id
     WHERE p.is_active AND s.qty <= $1 ORDER BY s.qty ASC, p.name LIMIT 30`,
    [settings.inventory.lowStockThreshold]
  );
  const { rows: recent } = await query(
    `SELECT id, code, status, total_cents, customer_snapshot->>'name' AS customer, created_at
     FROM orders ORDER BY created_at DESC LIMIT 6`
  );

  res.json({
    today: await agg(today),
    month: await agg(month),
    days,
    topProducts: top.map((t) => ({ ...t, qty: Number(t.qty), cents: Number(t.cents) })),
    lowStock: low,
    recentOrders: recent,
    lowStockThreshold: settings.inventory.lowStockThreshold,
  });
});

/* ---------- Categorias ---------- */
r.get('/categories', async (req, res) => {
  const { rows } = await query('SELECT * FROM categories ORDER BY sort');
  res.json(rows);
});

/* ---------- Produtos ---------- */
r.get('/products', async (req, res) => {
  const { q, category } = req.query;
  res.json(await listProducts({ q, category, sort: 'novidades' }, { includeInactive: true }));
});

r.get('/products/:id', async (req, res) => {
  const p = await getProduct({ id: Number(req.params.id) }, { includeInactive: true });
  if (!p) return res.status(404).json({ error: 'Produto não encontrado' });
  res.json(p);
});

async function uniqueSlug(db, name, excludeId) {
  const base = slugify(name) || 'produto';
  let slug = base;
  for (let i = 2; ; i++) {
    const { rows } = await db.query('SELECT id FROM products WHERE slug = $1 AND id <> $2', [slug, excludeId || 0]);
    if (!rows.length) return slug;
    slug = `${base}-${i}`;
  }
}

async function saveProduct(id, data) {
  return tx(async (db) => {
    const slug = await uniqueSlug(db, data.name, id);
    const vals = [
      slug, data.name, data.description, data.categoryId, data.gender, data.priceCents,
      data.promoPriceCents ?? null, JSON.stringify(data.images), JSON.stringify(data.colors),
      JSON.stringify(data.sizes), data.isActive, data.isNew,
    ];
    let pid = id;
    if (id) {
      const { rowCount } = await db.query(
        `UPDATE products SET slug=$1, name=$2, description=$3, category_id=$4, gender=$5, price_cents=$6,
           promo_price_cents=$7, images=$8, colors=$9, sizes=$10, is_active=$11, is_new=$12, updated_at=now()
         WHERE id=$13`,
        [...vals, id]
      );
      if (!rowCount) throw new OrderError('Produto não encontrado', 404);
    } else {
      const { rows } = await db.query(
        `INSERT INTO products (slug, name, description, category_id, gender, price_cents, promo_price_cents,
           images, colors, sizes, is_active, is_new) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
        vals
      );
      pid = rows[0].id;
    }
    // estoque: uma linha por tamanho × cor
    const colorNames = data.colors.map((c) => c.name);
    await db.query(
      `DELETE FROM stock WHERE product_id = $1 AND (NOT (size = ANY($2::text[])) OR NOT (color = ANY($3::text[])))`,
      [pid, data.sizes, colorNames]
    );
    const given = new Map(data.stock.map((s) => [`${s.size}|${s.color}`, s.qty]));
    for (const size of data.sizes) {
      for (const color of colorNames) {
        await db.query(
          `INSERT INTO stock (product_id, size, color, qty) VALUES ($1,$2,$3,$4)
           ON CONFLICT (product_id, size, color) DO UPDATE SET qty = EXCLUDED.qty`,
          [pid, size, color, given.get(`${size}|${color}`) ?? 0]
        );
      }
    }
    return pid;
  });
}

r.post('/products', async (req, res) => {
  const v = validate(productSchema, req.body);
  if (v.error) return res.status(400).json(v);
  const id = await saveProduct(null, v.data);
  res.status(201).json(await getProduct({ id }, { includeInactive: true }));
});

r.put('/products/:id', async (req, res) => {
  const v = validate(productSchema, req.body);
  if (v.error) return res.status(400).json(v);
  try {
    const id = await saveProduct(Number(req.params.id), v.data);
    res.json(await getProduct({ id }, { includeInactive: true }));
  } catch (e) {
    if (e instanceof OrderError) return res.status(e.status).json({ error: e.message });
    throw e;
  }
});

r.patch('/products/:id/active', async (req, res) => {
  const active = !!req.body?.active;
  const { rowCount } = await query('UPDATE products SET is_active = $2, updated_at = now() WHERE id = $1', [
    Number(req.params.id),
    active,
  ]);
  if (!rowCount) return res.status(404).json({ error: 'Produto não encontrado' });
  res.json({ ok: true, active });
});

/* ---------- Estoque ---------- */
r.get('/stock', async (req, res) => {
  const settings = await getSettings();
  const { rows } = await query(
    `SELECT s.product_id, p.name, p.is_active, c.name AS category, s.size, s.color, s.qty
     FROM stock s JOIN products p ON p.id = s.product_id JOIN categories c ON c.id = p.category_id
     ${req.query.low ? 'WHERE s.qty <= $1' : 'WHERE $1::int IS NOT NULL'}
     ORDER BY p.name, s.color, s.size`,
    [settings.inventory.lowStockThreshold]
  );
  res.json({ rows, threshold: settings.inventory.lowStockThreshold });
});

r.patch('/stock', async (req, res) => {
  const v = validate(
    z.object({ productId: z.number().int(), size: z.string(), color: z.string(), qty: z.number().int().min(0).max(9999) }),
    req.body
  );
  if (v.error) return res.status(400).json(v);
  const { rowCount } = await query('UPDATE stock SET qty = $4 WHERE product_id = $1 AND size = $2 AND color = $3', [
    v.data.productId, v.data.size, v.data.color, v.data.qty,
  ]);
  if (!rowCount) return res.status(404).json({ error: 'Item de estoque não encontrado' });
  res.json({ ok: true });
});

/* ---------- Pedidos ---------- */
r.get('/orders', async (req, res) => {
  const params = [];
  const where = [];
  if (req.query.status && ORDER_STATUSES.includes(req.query.status)) {
    params.push(req.query.status);
    where.push(`o.status = $${params.length}`);
  }
  if (req.query.q) {
    params.push(`%${String(req.query.q).toLowerCase()}%`);
    where.push(`(LOWER(o.code) LIKE $${params.length} OR LOWER(o.customer_snapshot->>'name') LIKE $${params.length} OR o.customer_snapshot->>'phone' LIKE $${params.length})`);
  }
  const { rows } = await query(
    `SELECT o.id, o.code, o.status, o.total_cents, o.delivery_method, o.payment_method, o.created_at,
       o.customer_snapshot->>'name' AS customer, o.customer_snapshot->>'phone' AS phone,
       (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) AS items
     FROM orders o ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY o.created_at DESC LIMIT 300`,
    params
  );
  const { rows: counts } = await query('SELECT status, COUNT(*) AS n FROM orders GROUP BY status');
  res.json({
    orders: rows.map((o) => ({ ...o, items: Number(o.items) })),
    counts: Object.fromEntries(counts.map((c) => [c.status, Number(c.n)])),
  });
});

r.get('/orders/:id', async (req, res) => {
  const o = await getOrderWithItems(Number(req.params.id));
  if (!o) return res.status(404).json({ error: 'Pedido não encontrado' });
  res.json(o);
});

r.patch('/orders/:id/status', async (req, res) => {
  try {
    const o = await changeStatus(Number(req.params.id), req.body?.status, req.admin.name);
    res.json(o);
  } catch (e) {
    if (e instanceof OrderError) return res.status(e.status).json({ error: e.message });
    throw e;
  }
});

/* ---------- Clientes ---------- */
r.get('/customers', async (req, res) => {
  const params = [];
  let where = '';
  if (req.query.q) {
    params.push(`%${String(req.query.q).toLowerCase()}%`);
    where = `WHERE LOWER(c.name) LIKE $1 OR c.phone LIKE $1`;
  }
  const { rows } = await query(
    `SELECT c.id, c.name, c.phone, c.address->>'city' AS city, c.anonymized, c.created_at,
       COUNT(o.id) FILTER (WHERE o.status <> 'cancelado') AS orders,
       COALESCE(SUM(o.total_cents) FILTER (WHERE o.status = ANY($${params.length + 1}::text[])),0) AS spent_cents,
       MAX(o.created_at) AS last_order
     FROM customers c LEFT JOIN orders o ON o.customer_id = c.id ${where}
     GROUP BY c.id ORDER BY last_order DESC NULLS LAST LIMIT 500`,
    [...params, DEDUCTED_STATUSES]
  );
  res.json(rows.map((c) => ({ ...c, orders: Number(c.orders), spent_cents: Number(c.spent_cents) })));
});

r.get('/customers/:id', async (req, res) => {
  const { rows } = await query('SELECT * FROM customers WHERE id = $1', [Number(req.params.id)]);
  if (!rows[0]) return res.status(404).json({ error: 'Cliente não encontrada' });
  const { rows: orders } = await query(
    `SELECT o.id, o.code, o.status, o.total_cents, o.created_at,
       (SELECT json_agg(json_build_object('name', product_name, 'size', size, 'color', color, 'qty', qty))
        FROM order_items WHERE order_id = o.id) AS items
     FROM orders o WHERE customer_id = $1 ORDER BY created_at DESC`,
    [rows[0].id]
  );
  res.json({ ...rows[0], orders });
});

// LGPD: apaga os dados pessoais mantendo o histórico de vendas (anonimizado)
r.post('/customers/:id/anonymize', async (req, res) => {
  const id = Number(req.params.id);
  await tx(async (db) => {
    const anonPhone = `anon-${id}-${crypto.randomBytes(3).toString('hex')}`;
    await db.query(
      `UPDATE customers SET name = 'Cliente removida', phone = $2, email = NULL, address = NULL, anonymized = TRUE WHERE id = $1`,
      [id, anonPhone]
    );
    await db.query(
      `UPDATE orders SET customer_snapshot = '{"name":"Cliente removida","phone":"","address":null}'::jsonb, notes = NULL
       WHERE customer_id = $1`,
      [id]
    );
  });
  res.json({ ok: true });
});

/* ---------- Configurações ---------- */
r.get('/settings', async (req, res) => res.json(await getSettings()));

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const settingsSchema = z.object({
  store: z.object({
    name: z.string().trim().min(2).max(60),
    tagline: z.string().trim().max(140),
    instagram: z.string().trim().max(40),
    whatsapp: z.string().transform((s) => s.replace(/\D/g, '')).refine((d) => d.length >= 12 && d.length <= 13, 'WhatsApp: use 55 + DDD + número'),
    email: z.union([z.literal(''), z.string().email()]),
    hours: z.string().trim().max(200),
    address: z.object({
      street: z.string().max(120), district: z.string().max(80), city: z.string().max(80),
      state: z.string().max(2), cep: z.string().max(9),
    }),
    logoUrl: z.string().max(2000),
  }).partial().optional(),
  theme: z.object({ primary: hex, secondary: hex, accent: hex, background: hex }).optional(),
  banners: z.array(z.object({
    title: z.string().max(80), subtitle: z.string().max(160), cta: z.string().max(30),
    link: z.string().max(200), imageUrl: z.string().max(2000), color: hex,
  })).max(5).optional(),
  pages: z.object({ about: z.string().max(5000), exchanges: z.string().max(5000), privacy: z.string().max(5000) }).optional(),
  shipping: z.object({
    mode: z.enum(['regiao', 'combinar']), provider: z.string().max(20),
    table: z.object({ local: z.number().int().min(0), estado: z.number().int().min(0), nordeste: z.number().int().min(0), outras: z.number().int().min(0) }),
    freeAbove: z.number().int().min(0),
  }).optional(),
  payments: z.object({ pix: z.boolean(), cartao: z.boolean(), combinar: z.boolean(), provider: z.string().max(20), pixKeyHint: z.string().max(200) }).optional(),
  inventory: z.object({ lowStockThreshold: z.number().int().min(0).max(100) }).optional(),
});

r.put('/settings', async (req, res) => {
  const v = validate(settingsSchema, req.body);
  if (v.error) return res.status(400).json(v);
  const current = await getSettings();
  const data = { ...v.data };
  if (data.store) data.store = { ...current.store, ...data.store };
  res.json(await saveSettings(data));
});

/* ---------- Upload de imagens ---------- */
// Na demonstração as fotos ficam na pasta /uploads do servidor.
// Em produção (Vercel), troque por Supabase Storage ou Cloudinary — veja o README.
r.post('/upload', async (req, res) => {
  const m = /^data:(image\/(png|jpe?g|webp|gif));base64,(.+)$/.exec(req.body?.dataUrl || '');
  if (!m) return res.status(400).json({ error: 'Envie uma imagem PNG, JPG, WEBP ou GIF.' });
  const buf = Buffer.from(m[3], 'base64');
  if (buf.length > 3 * 1024 * 1024) return res.status(413).json({ error: 'Imagem acima de 3 MB.' });
  const ext = m[2] === 'jpeg' ? 'jpg' : m[2];
  const name = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  res.status(201).json({ url: `/uploads/${name}` });
});

export default r;
