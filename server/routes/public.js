import { Router } from 'express';
import { query } from '../db.js';
import { getSettings, publicSettings } from '../lib/settings.js';
import { listProducts, getProduct } from '../lib/products.js';
import { quoteShipping } from '../lib/shipping.js';
import { createOrder, OrderError } from '../lib/orders.js';
import { orderSchema, validate } from '../lib/validation.js';

const r = Router();

r.get('/settings', async (req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  res.json(publicSettings(await getSettings()));
});

r.get('/categories', async (req, res) => {
  const { rows } = await query(
    `SELECT c.id, c.slug, c.name, c.kind, c.emoji, c.color,
       (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_active) AS count
     FROM categories c ORDER BY c.sort`
  );
  res.set('Cache-Control', 'public, max-age=60');
  res.json(rows.map((c) => ({ ...c, count: Number(c.count) })));
});

r.get('/products', async (req, res) => {
  const { category, gender, q, min, max, size, color, sort, tag, limit } = req.query;
  const products = await listProducts({ category, gender, q, min, max, size, color, sort, tag, limit });
  res.json(products.map(({ sold, ...p }) => p)); // não expõe volume de vendas
});

r.get('/products/:slug', async (req, res) => {
  const p = await getProduct({ slug: req.params.slug });
  if (!p) return res.status(404).json({ error: 'Produto não encontrado' });
  const { sold, ...pub } = p;
  // A cliente só precisa saber se tem ou não (e "últimas unidades")
  pub.stock = p.stock.map((s) => ({ size: s.size, color: s.color, qty: Math.min(s.qty, 10) }));
  res.json(pub);
});

r.post('/shipping/quote', async (req, res) => {
  const settings = await getSettings();
  const q = await quoteShipping({
    cep: req.body?.cep,
    subtotalCents: Number(req.body?.subtotalCents) || 0,
    settings,
  });
  if (q.error) return res.status(400).json(q);
  res.json(q);
});

r.post('/orders', async (req, res) => {
  const v = validate(orderSchema, req.body);
  if (v.error) return res.status(400).json(v);
  try {
    const settings = await getSettings();
    res.status(201).json(await createOrder(v.data, settings));
  } catch (e) {
    if (e instanceof OrderError) return res.status(e.status).json({ error: e.message, details: e.details });
    throw e;
  }
});

export default r;
