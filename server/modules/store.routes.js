// Rotas públicas (loja). Nada aqui expõe dados de clientes ou números internos.
import { Router } from 'express';
import { z } from 'zod';
import { query, getDb } from '../db/client.js';
import { parse, onlyDigits, orderCode, HttpError } from '../utils/http.js';
import { orderSchema, cartItems } from '../utils/schemas.js';
import { getSettings, publicSettings } from './settings/settings.service.js';
import { listProducts, getProduct, relatedProducts } from './products/products.service.js';
import { createOrder, checkItems } from './orders/orders.service.js';
import { quoteShipping } from '../integrations/shipping.js';
import { lookupCep } from '../integrations/cep.js';
import { rateLimit } from '../middlewares/security.js';
import { STATUS_LABEL } from './settings/defaults.js';

const r = Router();
const orderLimit = rateLimit({ windowMs: 15 * 60e3, max: 20, message: 'Muitos pedidos em pouco tempo. Aguarde alguns minutos.' });
const lookupLimit = rateLimit({ windowMs: 15 * 60e3, max: 30 });

// a loja não mostra quanto vendeu nem quantas peças exatas existem
const publicProduct = ({ sold, isSample, ...p }) => p;

r.get('/settings', async (req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  res.json(publicSettings(await getSettings()));
});

r.get('/banners', async (req, res) => {
  const { rows } = await query(
    `SELECT id, title, subtitle, cta_label AS "ctaLabel", cta_link AS "ctaLink", image_url AS "imageUrl", background
     FROM banners WHERE active ORDER BY sort, id`);
  res.set('Cache-Control', 'public, max-age=60');
  res.json(rows);
});

r.get('/categories', async (req, res) => {
  const { rows } = await query(
    `SELECT c.id, c.slug, c.name, c.description, c.kind, c.image_url AS "imageUrl", c.color,
       (SELECT COUNT(*)::int FROM products p WHERE p.category_id = c.id AND p.is_active) AS "productCount"
     FROM categories c ORDER BY c.sort, c.id`);
  res.set('Cache-Control', 'public, max-age=60');
  res.json(rows);
});

r.get('/products', async (req, res) => {
  const { category, gender, q, min, max, size, color, inStock, sort, tag, limit, ids } = req.query;
  const list = await listProducts({ category, gender, q, min, max, size, color, inStock, sort, tag, limit, ids });
  res.json(list.map(publicProduct));
});

r.get('/products/:slug', async (req, res) => {
  const p = await getProduct({ slug: req.params.slug });
  if (!p) throw new HttpError(404, 'Produto não encontrado.');
  const related = await relatedProducts(p);
  const out = publicProduct(p);
  out.variants = p.variants.filter((v) => v.active).map(({ sku, active, ...v }) => ({ ...v, quantity: Math.min(v.quantity, 10) }));
  res.json({ product: out, related: related.map(publicProduct) });
});

/** Confere o carrinho antes do checkout (estoque e preço atuais) */
r.post('/cart/validate', async (req, res) => {
  const items = parse(z.object({ items: cartItems }), req.body).items;
  const { lines, problems } = await checkItems(await getDb(), items);
  res.json({ ok: problems.length === 0, lines, problems });
});

r.post('/shipping/quote', async (req, res) => {
  const { cep, subtotalCents } = parse(z.object({ cep: z.string(), subtotalCents: z.number().int().min(0).default(0) }), req.body);
  const q = await quoteShipping({ cep, subtotalCents, settings: await getSettings() });
  if (q.error) throw new HttpError(400, q.error);
  res.json(q);
});

r.get('/cep/:cep', lookupLimit, async (req, res) => {
  const s = await getSettings();
  if (!s.integrations.cepLookup) throw new HttpError(404, 'Consulta de CEP desativada.');
  const out = await lookupCep(req.params.cep).catch(() => ({ error: 'Não foi possível consultar o CEP agora.' }));
  if (out.error) throw new HttpError(400, out.error);
  res.json(out);
});

r.post('/orders', orderLimit, async (req, res) => {
  const input = parse(orderSchema, req.body);
  res.status(201).json(await createOrder(input, await getSettings()));
});

/** "Meus pedidos": a cliente consulta o status com o número do pedido + telefone */
r.post('/orders/lookup', lookupLimit, async (req, res) => {
  const { number, phone } = parse(z.object({ number: z.string(), phone: z.string() }), req.body);
  const n = Number(onlyDigits(number));
  const { rows } = await query(
    `SELECT o.number, o.status, o.total_cents, o.delivery_method, o.created_at, o.updated_at,
       (SELECT json_agg(json_build_object('name', product_name, 'size', size, 'color', color, 'quantity', quantity) ORDER BY id)
        FROM order_items WHERE order_id = o.id) AS items
     FROM orders o WHERE o.number = $1 AND o.customer_snapshot->>'phone' = $2`,
    [n, onlyDigits(phone)]);
  if (!rows[0]) throw new HttpError(404, 'Pedido não encontrado. Confira o número e o telefone usados na compra.');
  const o = rows[0];
  res.json({ code: orderCode(o.number), status: o.status, statusLabel: STATUS_LABEL[o.status], totalCents: o.total_cents,
    delivery: o.delivery_method, createdAt: o.created_at, updatedAt: o.updated_at, items: o.items });
});

export default r;
