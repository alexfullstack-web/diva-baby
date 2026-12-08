import { query, transaction } from '../../db/client.js';
import { HttpError, slugify } from '../../utils/http.js';
import { DEDUCTED_STATUSES } from '../settings/defaults.js';

const STOCK = `(SELECT COALESCE(SUM(i.quantity),0) FROM product_variants v JOIN inventory i ON i.variant_id = v.id
               WHERE v.product_id = p.id AND v.active)`;
const SOLD = `(SELECT COALESCE(SUM(oi.quantity),0) FROM order_items oi JOIN orders o ON o.id = oi.order_id
              WHERE oi.product_id = p.id AND o.status = ANY('{${DEDUCTED_STATUSES.join(',')}}'::text[]))`;
const COVER = `(SELECT json_build_object('url', url, 'thumb', thumb_url) FROM product_images pi
               WHERE pi.product_id = p.id ORDER BY (pi.color IS NOT NULL), sort, id LIMIT 1)`;

const BASE = `SELECT p.*, c.slug AS category_slug, c.name AS category_name, c.kind AS category_kind,
  ${STOCK} AS stock, ${SOLD} AS sold, ${COVER} AS cover FROM products p JOIN categories c ON c.id = p.category_id`;

export function mapProduct(r) {
  const final = r.promo_price_cents ?? r.price_cents;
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
    finalPriceCents: final,
    discountPercent: r.promo_price_cents ? Math.round((1 - r.promo_price_cents / r.price_cents) * 100) : 0,
    sizes: r.sizes,
    colors: r.colors,
    isActive: r.is_active,
    isFeatured: r.is_featured,
    isBestseller: r.is_bestseller,
    isSample: r.is_sample,
    stock: Number(r.stock ?? 0),
    sold: Number(r.sold ?? 0),
    cover: r.cover || null,
    createdAt: r.created_at,
  };
}

const SORTS = {
  recentes: 'p.created_at DESC, p.id DESC',
  'menor-preco': 'COALESCE(p.promo_price_cents, p.price_cents) ASC, p.id',
  'maior-preco': 'COALESCE(p.promo_price_cents, p.price_cents) DESC, p.id',
  'mais-vendidos': 'p.is_bestseller DESC, sold DESC, p.id',
};

/** Lista com filtros. Usada pela loja (só ativos) e pelo painel (todos). */
export async function listProducts(f = {}, { admin = false } = {}) {
  const where = [];
  const params = [];
  const add = (v) => (params.push(v), `$${params.length}`);
  if (!admin) where.push('p.is_active');
  if (f.category) where.push(`c.slug = ${add(f.category)}`);
  if (f.gender === 'menina' || f.gender === 'menino') where.push(`p.gender IN (${add(f.gender)}, 'unissex')`);
  if (f.q) {
    const t = add(`%${String(f.q).trim().toLowerCase()}%`);
    where.push(`(LOWER(p.name) LIKE ${t} OR LOWER(p.description) LIKE ${t} OR LOWER(c.name) LIKE ${t})`);
  }
  if (f.min) where.push(`COALESCE(p.promo_price_cents, p.price_cents) >= ${add(Math.round(Number(f.min) * 100))}`);
  if (f.max) where.push(`COALESCE(p.promo_price_cents, p.price_cents) <= ${add(Math.round(Number(f.max) * 100))}`);
  // tamanho e cor consideram só variações COM estoque
  const vf = [];
  if (f.size) vf.push(`v.size = ${add(String(f.size))}`);
  if (f.color) vf.push(`v.color = ${add(String(f.color))}`);
  if (vf.length || f.inStock === '1' || f.inStock === true) {
    where.push(`EXISTS (SELECT 1 FROM product_variants v JOIN inventory i ON i.variant_id = v.id
      WHERE v.product_id = p.id AND v.active AND i.quantity > 0 ${vf.length ? 'AND ' + vf.join(' AND ') : ''})`);
  }
  if (f.tag === 'novidades') where.push('p.is_featured');
  if (f.tag === 'promocoes') where.push('p.promo_price_cents IS NOT NULL');
  if (f.ids) where.push(`p.id = ANY(${add(String(f.ids).split(',').map(Number).filter(Boolean))}::int[])`);

  let order = SORTS[f.sort] || (f.tag === 'mais-vendidos' ? SORTS['mais-vendidos'] : SORTS.recentes);
  const limit = Math.min(Math.max(Number(f.limit) || 60, 1), 200);
  const { rows } = await query(
    `${BASE} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order} LIMIT ${limit}`,
    params
  );
  return rows.map(mapProduct);
}

/** Produto completo: variações com estoque e fotos */
export async function getProduct({ id, slug }, { admin = false } = {}) {
  const { rows } = await query(
    `${BASE} WHERE ${id ? 'p.id = $1' : 'p.slug = $1'} ${admin ? '' : 'AND p.is_active'}`,
    [id ?? slug]
  );
  if (!rows[0]) return null;
  const p = mapProduct(rows[0]);
  const [variants, images] = await Promise.all([
    query(
      `SELECT v.id, v.size, v.color, v.color_hex AS "colorHex", v.sku, v.active, COALESCE(i.quantity,0) AS quantity
       FROM product_variants v LEFT JOIN inventory i ON i.variant_id = v.id WHERE v.product_id = $1 ORDER BY v.id`,
      [p.id]
    ),
    query('SELECT id, url, thumb_url AS thumb, alt, color, sort FROM product_images WHERE product_id = $1 ORDER BY sort, id', [p.id]),
  ]);
  p.variants = variants.rows;
  p.images = images.rows;
  return p;
}

export async function relatedProducts(product, limit = 4) {
  const { rows } = await query(
    `${BASE} WHERE p.is_active AND p.id <> $1 AND (p.category_id = $2 OR p.gender = $3)
     ORDER BY (p.category_id = $2) DESC, ${STOCK} > 0 DESC, p.created_at DESC LIMIT $4`,
    [product.id, product.categoryId, product.gender, limit]
  );
  return rows.map(mapProduct);
}

/* ---------------- Painel: criar / editar / excluir ---------------- */

async function uniqueSlug(t, name, exceptId) {
  const base = slugify(name) || 'produto';
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const { rows } = await t.query('SELECT 1 FROM products WHERE slug = $1 AND id <> $2', [slug, exceptId || 0]);
    if (!rows.length) return slug;
  }
}

/**
 * Salva produto + fotos + variações (tamanho × cor) + estoque.
 * Mudanças de quantidade geram movimentação de estoque ('cadastro' na criação, 'ajuste' na edição).
 */
export async function saveProduct(id, data, user) {
  return transaction(async (t) => {
    const slug = await uniqueSlug(t, data.name, id);
    const vals = [slug, data.name, data.description, data.categoryId, data.gender, data.priceCents,
      data.promoPriceCents ?? null, JSON.stringify(data.sizes), JSON.stringify(data.colors),
      data.isActive, data.isFeatured, data.isBestseller];
    let pid = id;
    if (id) {
      const chk = await t.query('SELECT 1 FROM products WHERE id = $1', [id]);
      if (!chk.rows.length) throw new HttpError(404, 'Produto não encontrado.');
      await t.query(
        `UPDATE products SET slug=$1, name=$2, description=$3, category_id=$4, gender=$5, price_cents=$6,
         promo_price_cents=$7, sizes=$8, colors=$9, is_active=$10, is_featured=$11, is_bestseller=$12, updated_at=now()
         WHERE id=$13`, [...vals, id]);
    } else {
      const r = await t.query(
        `INSERT INTO products (slug,name,description,category_id,gender,price_cents,promo_price_cents,sizes,colors,
           is_active,is_featured,is_bestseller) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`, vals);
      pid = r.rows[0].id;
    }

    // Fotos: substitui a lista mantendo a ordem informada
    await t.query('DELETE FROM product_images WHERE product_id = $1', [pid]);
    for (const [i, img] of data.images.entries()) {
      await t.query(
        'INSERT INTO product_images (product_id, url, thumb_url, alt, color, sort) VALUES ($1,$2,$3,$4,$5,$6)',
        [pid, img.url, img.thumb || null, img.alt || data.name, img.color || null, i]
      );
    }

    // Variações
    const { rows: existing } = await t.query(
      `SELECT v.id, v.size, v.color, COALESCE(i.quantity,0) AS quantity FROM product_variants v
       LEFT JOIN inventory i ON i.variant_id = v.id WHERE v.product_id = $1`, [pid]);
    const byKey = new Map(existing.map((v) => [`${v.size}|${v.color}`, v]));
    const wanted = new Map(data.stock.map((s) => [`${s.size}|${s.color}`, s.quantity]));
    const keep = new Set();
    for (const size of data.sizes) {
      for (const color of data.colors) {
        const key = `${size}|${color.name}`;
        const qty = wanted.get(key) ?? 0;
        let v = byKey.get(key);
        if (!v) {
          const sku = `DB${String(pid).padStart(4, '0')}-${slugify(color.name).toUpperCase().slice(0, 6)}-${size}`;
          const r = await t.query(
            `INSERT INTO product_variants (product_id, size, color, color_hex, sku) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
            [pid, size, color.name, color.hex, sku]);
          v = { id: r.rows[0].id, quantity: 0 };
          await t.query('INSERT INTO inventory (variant_id, quantity) VALUES ($1, 0)', [v.id]);
        } else {
          await t.query('UPDATE product_variants SET color_hex = $2, active = TRUE WHERE id = $1', [v.id, color.hex]);
        }
        keep.add(v.id);
        const delta = qty - Number(v.quantity);
        if (delta !== 0) {
          await t.query('UPDATE inventory SET quantity = $2, updated_at = now() WHERE variant_id = $1', [v.id, qty]);
          await t.query(
            `INSERT INTO inventory_movements (variant_id, product_name, size, color, delta, balance_after, reason, user_id, note)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [v.id, data.name, size, color.name, delta, qty, id ? 'ajuste' : 'cadastro', user?.id ?? null,
              id ? 'Ajuste pela edição do produto' : 'Estoque inicial']);
        }
      }
    }
    // Variações removidas: desativadas (mantém o histórico dos pedidos)
    for (const v of existing) {
      if (!keep.has(v.id)) {
        await t.query('UPDATE product_variants SET active = FALSE WHERE id = $1', [v.id]);
        await t.query('UPDATE inventory SET quantity = 0 WHERE variant_id = $1', [v.id]);
      }
    }
    return pid;
  });
}

/** Excluir: produtos com pedidos não são apagados do banco (ficam inativos e fora da loja). */
export async function deleteProduct(id) {
  const { rows } = await query('SELECT COUNT(*)::int AS n FROM order_items WHERE product_id = $1', [id]);
  if (rows[0].n > 0) {
    await query("UPDATE products SET is_active = FALSE, updated_at = now() WHERE id = $1", [id]);
    return { archived: true, message: 'Este produto tem pedidos, então foi arquivado (desativado) para manter o histórico.' };
  }
  const r = await query('DELETE FROM products WHERE id = $1 RETURNING id', [id]);
  if (!r.rows.length) throw new HttpError(404, 'Produto não encontrado.');
  return { deleted: true, message: 'Produto excluído.' };
}
