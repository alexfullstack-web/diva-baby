// Rotas do painel. Todas exigem login (requireAuth) e são registradas na auditoria quando alteram dados.
import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import { query, transaction } from '../db/client.js';
import { parse, HttpError, orderCode, onlyDigits } from '../utils/http.js';
import { productSchema, adjustSchema, settingsSchema, bannerSchema } from '../utils/schemas.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { audit } from '../middlewares/audit.js';
import { getSettings, saveSettings } from './settings/settings.service.js';
import { listProducts, getProduct, saveProduct, deleteProduct } from './products/products.service.js';
import { changeStatus, getOrder } from './orders/orders.service.js';
import { DEDUCTED_STATUSES, ORDER_STATUSES } from './settings/defaults.js';
import { UPLOAD_DIR } from '../paths.js';

const r = Router();
r.use(requireAuth);
r.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

const id = (req) => {
  const n = Number(req.params.id);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'Identificador inválido.');
  return n;
};
// Início do dia/mês no fuso do Piauí (UTC-3, sem horário de verão)
const OFFSET = -3 * 3600e3;
function startOf(unit) {
  const l = new Date(Date.now() + OFFSET);
  return new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), unit === 'month' ? 1 : l.getUTCDate()) - OFFSET);
}

/* ======================= Dashboard ======================= */
r.get('/dashboard', async (req, res) => {
  const s = await getSettings();
  const today = startOf('day');
  const month = startOf('month');
  const from = new Date(today.getTime() - 13 * 864e5);
  const [k, daily, top, low, latest, byStatus] = await Promise.all([
    query(
      `SELECT
        (SELECT COUNT(*)::int FROM orders WHERE created_at >= $1) AS orders_today,
        (SELECT COUNT(*)::int FROM orders WHERE created_at >= $2) AS orders_month,
        (SELECT COALESCE(SUM(total_cents),0)::int FROM orders WHERE created_at >= $2 AND status = ANY($3::text[])) AS sold_month,
        (SELECT COALESCE(SUM(total_cents),0)::int FROM orders WHERE created_at >= $1 AND status = ANY($3::text[])) AS sold_today,
        (SELECT COALESCE(SUM(total_cents),0)::int FROM orders WHERE status = ANY($3::text[])) AS sold_total,
        (SELECT COUNT(*)::int FROM orders WHERE status = 'novo') AS pending,
        (SELECT COUNT(*)::int FROM products WHERE is_active) AS products_active,
        (SELECT COUNT(*)::int FROM products) AS products_total,
        (SELECT COUNT(*)::int FROM customers WHERE anonymized_at IS NULL) AS customers,
        (SELECT COUNT(*)::int FROM inventory i JOIN product_variants v ON v.id = i.variant_id JOIN products p ON p.id = v.product_id
          WHERE p.is_active AND v.active AND i.quantity <= $4) AS low_stock`,
      [today.toISOString(), month.toISOString(), DEDUCTED_STATUSES, s.inventory.lowStockThreshold]),
    query(`SELECT created_at, total_cents FROM orders WHERE created_at >= $1 AND status = ANY($2::text[])`,
      [from.toISOString(), DEDUCTED_STATUSES]),
    query(
      `SELECT oi.product_id, oi.product_name AS name, SUM(oi.quantity)::int AS qty, SUM(oi.quantity*oi.unit_price_cents)::int AS cents
       FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status = ANY($1::text[])
       GROUP BY oi.product_id, oi.product_name ORDER BY qty DESC, cents DESC LIMIT 5`, [DEDUCTED_STATUSES]),
    query(
      `SELECT p.id AS product_id, p.name, v.size, v.color, i.quantity FROM inventory i
       JOIN product_variants v ON v.id = i.variant_id JOIN products p ON p.id = v.product_id
       WHERE p.is_active AND v.active AND i.quantity <= $1 ORDER BY i.quantity, p.name LIMIT 50`,
      [s.inventory.lowStockThreshold]),
    query(`SELECT id, number, status, total_cents, customer_snapshot->>'name' AS customer, created_at
           FROM orders ORDER BY created_at DESC LIMIT 6`),
    query(`SELECT status, COUNT(*)::int AS n FROM orders GROUP BY status`),
  ]);
  const days = Array.from({ length: 14 }, (_, i) => {
    const start = new Date(from.getTime() + i * 864e5);
    const end = new Date(start.getTime() + 864e5);
    const label = new Date(start.getTime() - OFFSET).toISOString().slice(5, 10).split('-').reverse().join('/');
    const sel = daily.rows.filter((o) => new Date(o.created_at) >= start && new Date(o.created_at) < end);
    return { label, cents: sel.reduce((a, o) => a + o.total_cents, 0), orders: sel.length };
  });
  res.json({
    kpis: k.rows[0], days, topProducts: top.rows,
    lowStock: low.rows, lowStockThreshold: s.inventory.lowStockThreshold,
    latestOrders: latest.rows.map((o) => ({ ...o, code: orderCode(o.number) })),
    byStatus: Object.fromEntries(byStatus.rows.map((x) => [x.status, x.n])),
  });
});

/* ======================= Categorias ======================= */
r.get('/categories', async (req, res) => {
  const { rows } = await query('SELECT id, slug, name, kind FROM categories ORDER BY sort, id');
  res.json(rows);
});

/* ======================= Produtos ======================= */
r.get('/products', async (req, res) => {
  const { q, category, sort } = req.query;
  res.json(await listProducts({ q, category, sort: sort || 'recentes', limit: 200 }, { admin: true }));
});
r.get('/products/:id', async (req, res) => {
  const p = await getProduct({ id: id(req) }, { admin: true });
  if (!p) throw new HttpError(404, 'Produto não encontrado.');
  res.json(p);
});
r.post('/products', async (req, res) => {
  const data = parse(productSchema, req.body);
  const pid = await saveProduct(null, data, req.user);
  await audit(req, 'criar', 'produto', pid, { nome: data.name });
  res.status(201).json(await getProduct({ id: pid }, { admin: true }));
});
r.put('/products/:id', async (req, res) => {
  const data = parse(productSchema, req.body);
  const pid = await saveProduct(id(req), data, req.user);
  await audit(req, 'editar', 'produto', pid, { nome: data.name });
  res.json(await getProduct({ id: pid }, { admin: true }));
});
r.patch('/products/:id/active', async (req, res) => {
  const { active } = parse(z.object({ active: z.boolean() }), req.body);
  const { rows } = await query('UPDATE products SET is_active = $2, updated_at = now() WHERE id = $1 RETURNING name', [id(req), active]);
  if (!rows[0]) throw new HttpError(404, 'Produto não encontrado.');
  await audit(req, active ? 'ativar' : 'desativar', 'produto', id(req), { nome: rows[0].name });
  res.json({ ok: true, active });
});
r.delete('/products/:id', async (req, res) => {
  const out = await deleteProduct(id(req));
  await audit(req, out.archived ? 'arquivar' : 'excluir', 'produto', id(req));
  res.json(out);
});

/* ======================= Pedidos ======================= */
r.get('/orders', async (req, res) => {
  const where = [];
  const params = [];
  if (ORDER_STATUSES.includes(req.query.status)) { params.push(req.query.status); where.push(`o.status = $${params.length}`); }
  if (req.query.q) {
    const q = String(req.query.q).trim().toLowerCase();
    params.push(`%${q}%`);
    const p = `$${params.length}`;
    const n = Number(onlyDigits(q));
    where.push(`(LOWER(o.customer_snapshot->>'name') LIKE ${p} OR o.customer_snapshot->>'phone' LIKE ${p}${n ? ` OR o.number = ${n}` : ''})`);
  }
  const { rows } = await query(
    `SELECT o.id, o.number, o.status, o.total_cents, o.subtotal_cents, o.payment_method, o.delivery_method, o.created_at,
       o.customer_snapshot->>'name' AS customer, o.customer_snapshot->>'phone' AS phone,
       (SELECT string_agg(oi.quantity || 'x ' || oi.product_name || ' (' || oi.size || ', ' || oi.color || ')', '; ' ORDER BY oi.id)
        FROM order_items oi WHERE oi.order_id = o.id) AS products
     FROM orders o ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY o.created_at DESC LIMIT 300`, params);
  const { rows: counts } = await query('SELECT status, COUNT(*)::int AS n FROM orders GROUP BY status');
  res.json({ orders: rows.map((o) => ({ ...o, code: orderCode(o.number) })), counts: Object.fromEntries(counts.map((c) => [c.status, c.n])) });
});
r.get('/orders/:id', async (req, res) => {
  const o = await getOrder(id(req));
  if (!o) throw new HttpError(404, 'Pedido não encontrado.');
  res.json(o);
});
r.patch('/orders/:id/status', async (req, res) => {
  const { status, note } = parse(z.object({ status: z.enum(ORDER_STATUSES), note: z.string().trim().max(200).optional() }), req.body);
  const out = await changeStatus(id(req), status, req.user, note);
  await audit(req, 'alterar status', 'pedido', id(req), { status });
  res.json(out);
});

/* ======================= Estoque ======================= */
r.get('/inventory', async (req, res) => {
  const s = await getSettings();
  const th = s.inventory.lowStockThreshold;
  const params = [th];
  const where = ['v.active'];
  if (req.query.filter === 'baixo') where.push('i.quantity > 0 AND i.quantity <= $1');
  if (req.query.filter === 'sem-estoque') where.push('i.quantity = 0');
  if (req.query.q) { params.push(`%${String(req.query.q).toLowerCase()}%`); where.push(`LOWER(p.name) LIKE $${params.length}`); }
  const { rows } = await query(
    `SELECT v.id AS variant_id, v.sku, v.size, v.color, v.color_hex, i.quantity, i.updated_at,
       p.id AS product_id, p.name, p.is_active, c.name AS category,
       (SELECT COALESCE(SUM(i2.quantity),0)::int FROM product_variants v2 JOIN inventory i2 ON i2.variant_id = v2.id
         WHERE v2.product_id = p.id AND v2.active) AS product_total
     FROM product_variants v JOIN inventory i ON i.variant_id = v.id JOIN products p ON p.id = v.product_id
     JOIN categories c ON c.id = p.category_id
     WHERE ${where.join(' AND ')} AND $1::int IS NOT NULL ORDER BY p.name, v.color, v.id`, params);
  const { rows: [sum] } = await query(
    `SELECT COUNT(*) FILTER (WHERE i.quantity = 0)::int AS zero,
            COUNT(*) FILTER (WHERE i.quantity > 0 AND i.quantity <= $1)::int AS low,
            (SELECT COUNT(*)::int FROM products p WHERE p.is_active AND NOT EXISTS (
              SELECT 1 FROM product_variants v JOIN inventory i ON i.variant_id = v.id WHERE v.product_id = p.id AND v.active AND i.quantity > 0)) AS sold_out_products
     FROM product_variants v JOIN inventory i ON i.variant_id = v.id JOIN products p ON p.id = v.product_id WHERE v.active AND p.is_active`, [th]);
  res.json({ rows, threshold: th, summary: sum });
});

r.post('/inventory/adjust', async (req, res) => {
  const a = parse(adjustSchema, req.body);
  const out = await transaction(async (t) => {
    const { rows } = await t.query(
      `SELECT v.*, p.name, i.quantity FROM product_variants v JOIN products p ON p.id = v.product_id
       JOIN inventory i ON i.variant_id = v.id WHERE v.id = $1 FOR UPDATE OF i`, [a.variantId]);
    const v = rows[0];
    if (!v) throw new HttpError(404, 'Variação não encontrada.');
    const next = a.mode === 'entrada' ? v.quantity + a.quantity : a.mode === 'saida' ? v.quantity - a.quantity : a.quantity;
    if (next < 0) throw new HttpError(400, `Não dá para tirar ${a.quantity}: há só ${v.quantity} em estoque.`);
    const delta = next - v.quantity;
    if (delta === 0) return { quantity: next, unchanged: true };
    await t.query('UPDATE inventory SET quantity = $2, updated_at = now() WHERE variant_id = $1', [v.id, next]);
    await t.query(
      `INSERT INTO inventory_movements (variant_id, product_name, size, color, delta, balance_after, reason, user_id, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [v.id, v.name, v.size, v.color, delta, next, a.mode === 'entrada' ? 'entrada' : 'ajuste', req.user.id, a.note]);
    return { quantity: next, delta };
  });
  await audit(req, 'ajustar estoque', 'variacao', a.variantId, { modo: a.mode, quantidade: a.quantity, motivo: a.note });
  res.json(out);
});

r.get('/inventory/movements', async (req, res) => {
  const params = [];
  let where = '';
  if (req.query.variantId) { params.push(Number(req.query.variantId)); where = `WHERE m.variant_id = $1`; }
  const { rows } = await query(
    `SELECT m.*, u.name AS user_name, o.number AS order_number FROM inventory_movements m
     LEFT JOIN users u ON u.id = m.user_id LEFT JOIN orders o ON o.id = m.order_id
     ${where} ORDER BY m.created_at DESC, m.id DESC LIMIT 200`, params);
  res.json(rows.map((m) => ({ ...m, order_code: m.order_number ? orderCode(m.order_number) : null })));
});

/* ======================= Clientes ======================= */
r.get('/customers', async (req, res) => {
  const params = [DEDUCTED_STATUSES];
  let where = '';
  if (req.query.q) { params.push(`%${String(req.query.q).toLowerCase()}%`); where = `WHERE LOWER(c.name) LIKE $2 OR c.phone LIKE $2`; }
  const { rows } = await query(
    `SELECT c.id, c.name, c.phone, c.address, c.anonymized_at, c.created_at,
       MIN(o.created_at) AS first_order, MAX(o.created_at) AS last_order,
       COUNT(o.id) FILTER (WHERE o.status <> 'cancelado')::int AS orders,
       COALESCE(SUM(o.total_cents) FILTER (WHERE o.status = ANY($1::text[])),0)::int AS spent_cents
     FROM customers c LEFT JOIN orders o ON o.customer_id = c.id ${where}
     GROUP BY c.id ORDER BY last_order DESC NULLS LAST LIMIT 500`, params);
  res.json(rows);
});
r.get('/customers/:id', async (req, res) => {
  const { rows } = await query('SELECT * FROM customers WHERE id = $1', [id(req)]);
  if (!rows[0]) throw new HttpError(404, 'Cliente não encontrada.');
  const { rows: orders } = await query(
    `SELECT o.id, o.number, o.status, o.total_cents, o.payment_method, o.delivery_method, o.created_at,
       (SELECT json_agg(json_build_object('name', product_name, 'size', size, 'color', color, 'quantity', quantity) ORDER BY id)
        FROM order_items WHERE order_id = o.id) AS items
     FROM orders o WHERE customer_id = $1 ORDER BY created_at DESC`, [rows[0].id]);
  await audit(req, 'visualizar', 'cliente', rows[0].id);
  res.json({ ...rows[0], orders: orders.map((o) => ({ ...o, code: orderCode(o.number) })) });
});

async function anonymize(t, customerId) {
  await t.query(
    `UPDATE customers SET name = 'Cliente removida', phone = $2, address = NULL, anonymized_at = now() WHERE id = $1`,
    [customerId, `anon-${customerId}-${crypto.randomBytes(3).toString('hex')}`]);
  await t.query(
    `UPDATE orders SET customer_snapshot = '{"name":"Cliente removida","phone":"","address":null}'::jsonb, notes = NULL
     WHERE customer_id = $1`, [customerId]);
}
// LGPD: apaga dados pessoais e mantém o histórico de vendas anonimizado
r.post('/customers/:id/anonymize', requireRole('admin'), async (req, res) => {
  await transaction((t) => anonymize(t, id(req)));
  await audit(req, 'anonimizar (LGPD)', 'cliente', id(req));
  res.json({ ok: true });
});
// Regra de retenção: anonimiza clientes sem pedidos há mais de N meses
r.post('/customers/retention', requireRole('admin'), async (req, res) => {
  const months = (await getSettings()).privacy.retentionMonths;
  const { rows } = await query(
    `SELECT c.id FROM customers c WHERE c.anonymized_at IS NULL AND COALESCE(
       (SELECT MAX(created_at) FROM orders o WHERE o.customer_id = c.id), c.created_at) < now() - ($1 || ' months')::interval`,
    [String(months)]);
  await transaction(async (t) => { for (const c of rows) await anonymize(t, c.id); });
  await audit(req, 'aplicar retenção', 'cliente', null, { meses: months, anonimizadas: rows.length });
  res.json({ ok: true, anonymized: rows.length, months });
});

/* ======================= Configurações e banners ======================= */
r.get('/settings', async (req, res) => res.json(await getSettings()));
r.put('/settings', requireRole('admin'), async (req, res) => {
  const data = parse(settingsSchema, req.body);
  const saved = await saveSettings(data);
  await audit(req, 'alterar', 'configuracoes', null, { secoes: Object.keys(data) });
  res.json(saved);
});

r.get('/banners', async (req, res) => {
  const { rows } = await query(
    `SELECT id, title, subtitle, cta_label AS "ctaLabel", cta_link AS "ctaLink", image_url AS "imageUrl", background, active, sort
     FROM banners ORDER BY sort, id`);
  res.json(rows);
});
r.post('/banners', requireRole('admin'), async (req, res) => {
  const b = parse(bannerSchema, req.body);
  const { rows } = await query(
    `INSERT INTO banners (title, subtitle, cta_label, cta_link, image_url, background, active, sort)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [b.title, b.subtitle, b.ctaLabel, b.ctaLink, b.imageUrl || null, b.background, b.active, b.sort]);
  await audit(req, 'criar', 'banner', rows[0].id);
  res.status(201).json({ id: rows[0].id });
});
r.put('/banners/:id', requireRole('admin'), async (req, res) => {
  const b = parse(bannerSchema, req.body);
  const { rows } = await query(
    `UPDATE banners SET title=$2, subtitle=$3, cta_label=$4, cta_link=$5, image_url=$6, background=$7, active=$8, sort=$9
     WHERE id=$1 RETURNING id`,
    [id(req), b.title, b.subtitle, b.ctaLabel, b.ctaLink, b.imageUrl || null, b.background, b.active, b.sort]);
  if (!rows[0]) throw new HttpError(404, 'Banner não encontrado.');
  await audit(req, 'editar', 'banner', id(req));
  res.json({ ok: true });
});
r.delete('/banners/:id', requireRole('admin'), async (req, res) => {
  await query('DELETE FROM banners WHERE id = $1', [id(req)]);
  await audit(req, 'excluir', 'banner', id(req));
  res.json({ ok: true });
});

/* ======================= Upload de imagens ======================= */
// Demonstração: salva em .data/uploads. Produção: troque por Supabase Storage (ver README).
r.post('/uploads', async (req, res) => {
  const { dataUrl } = parse(z.object({ dataUrl: z.string().max(7_000_000) }), req.body);
  const m = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new HttpError(400, 'Envie uma imagem PNG, JPG ou WEBP.');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 4 * 1024 * 1024) throw new HttpError(413, 'Imagem acima de 4 MB.');
  // confere a assinatura real do arquivo (não confia só no tipo informado)
  const sig = buf.subarray(0, 12).toString('hex');
  const real = sig.startsWith('89504e47') ? 'png' : sig.startsWith('ffd8ff') ? 'jpg' : sig.slice(16, 24) === '57454250' ? 'webp' : null;
  if (!real) throw new HttpError(400, 'O arquivo não é uma imagem válida.');
  const name = `${Date.now()}-${crypto.randomBytes(5).toString('hex')}.${real}`;
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  await audit(req, 'enviar', 'imagem', name);
  res.status(201).json({ url: `/uploads/${name}` });
});

/* ======================= Auditoria ======================= */
r.get('/audit', requireRole('admin'), async (req, res) => {
  const { rows } = await query('SELECT * FROM audit_logs ORDER BY created_at DESC, id DESC LIMIT 300');
  res.json(rows);
});

export default r;
