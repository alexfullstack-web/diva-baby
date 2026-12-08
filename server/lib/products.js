import { query } from '../db.js';
import { DEDUCTED_STATUSES } from './defaults.js';

export function mapProduct(r) {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    categoryId: r.category_id,
    categorySlug: r.category_slug,
    categoryName: r.category_name,
    categoryKind: r.category_kind,
    gender: r.gender,
    priceCents: r.price_cents,
    promoPriceCents: r.promo_price_cents,
    finalPriceCents: r.promo_price_cents ?? r.price_cents,
    images: r.images || [],
    colors: r.colors || [],
    sizes: r.sizes || [],
    isActive: r.is_active,
    isNew: r.is_new,
    isSample: r.is_sample,
    totalStock: r.total_stock == null ? undefined : Number(r.total_stock),
    sold: r.sold == null ? undefined : Number(r.sold),
    createdAt: r.created_at,
  };
}

const deducted = DEDUCTED_STATUSES.map((s) => `'${s}'`).join(',');

export const PRODUCT_SELECT = `
  SELECT p.*, c.slug AS category_slug, c.name AS category_name, c.kind AS category_kind,
    (SELECT COALESCE(SUM(qty),0) FROM stock s WHERE s.product_id = p.id) AS total_stock,
    (SELECT COALESCE(SUM(oi.qty),0) FROM order_items oi JOIN orders o ON o.id = oi.order_id
      WHERE oi.product_id = p.id AND o.status IN (${deducted})) AS sold
  FROM products p JOIN categories c ON c.id = p.category_id`;

const SORTS = {
  relevancia: 'p.is_new DESC, p.created_at DESC',
  novidades: 'p.created_at DESC',
  'mais-vendidos': 'sold DESC, p.created_at DESC',
  'menor-preco': 'COALESCE(p.promo_price_cents, p.price_cents) ASC',
  'maior-preco': 'COALESCE(p.promo_price_cents, p.price_cents) DESC',
};

export async function listProducts(f = {}, { includeInactive = false } = {}) {
  const where = [];
  const params = [];
  const p = (v) => {
    params.push(v);
    return `$${params.length}`;
  };
  if (!includeInactive) where.push('p.is_active = TRUE');
  if (f.category) where.push(`c.slug = ${p(f.category)}`);
  if (f.gender) where.push(`(p.gender = ${p(f.gender)} OR p.gender = 'unissex')`);
  if (f.q) {
    const term = `%${String(f.q).trim().toLowerCase()}%`;
    where.push(`(LOWER(p.name) LIKE ${p(term)} OR LOWER(p.description) LIKE $${params.length} OR LOWER(c.name) LIKE $${params.length})`);
  }
  if (f.min) where.push(`COALESCE(p.promo_price_cents, p.price_cents) >= ${p(Number(f.min) * 100)}`);
  if (f.max) where.push(`COALESCE(p.promo_price_cents, p.price_cents) <= ${p(Number(f.max) * 100)}`);
  if (f.size) where.push(`EXISTS (SELECT 1 FROM stock s WHERE s.product_id = p.id AND s.size = ${p(f.size)} AND s.qty > 0)`);
  if (f.color) where.push(`EXISTS (SELECT 1 FROM stock s WHERE s.product_id = p.id AND s.color = ${p(f.color)} AND s.qty > 0)`);
  if (f.tag === 'novidades') where.push('p.is_new = TRUE');
  if (f.tag === 'promocao') where.push('p.promo_price_cents IS NOT NULL');

  let sort = SORTS[f.sort] || SORTS.relevancia;
  if (f.tag === 'mais-vendidos' && !f.sort) sort = SORTS['mais-vendidos'];
  const limit = Math.min(Number(f.limit) || 200, 200);

  const sql = `${PRODUCT_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ${sort} LIMIT ${limit}`;
  const { rows } = await query(sql, params);
  return rows.map(mapProduct);
}

export async function getProduct({ slug, id }, { includeInactive = false } = {}) {
  const cond = slug ? 'p.slug = $1' : 'p.id = $1';
  const { rows } = await query(
    `${PRODUCT_SELECT} WHERE ${cond} ${includeInactive ? '' : 'AND p.is_active = TRUE'}`,
    [slug ?? id]
  );
  if (!rows[0]) return null;
  const product = mapProduct(rows[0]);
  const st = await query('SELECT size, color, qty FROM stock WHERE product_id = $1', [product.id]);
  product.stock = st.rows;
  return product;
}

export function slugify(s) {
  return String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80);
}
