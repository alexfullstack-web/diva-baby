// API SIMULADA da demonstração. Mesmas rotas e respostas que um backend real teria,
// mas tudo roda no navegador. Trocar por uma API de verdade = trocar o "adapter" em src/services/api.js.
import { z } from 'zod';
import { getDb, save, transaction, insert, saveProductRows, resetDemo, registerChangeStatus } from './db.js';
import { HttpError, parse, onlyDigits, orderCode, brl, formatPhone } from './utils.js';
import { orderSchema, cartItems, productSchema, adjustSchema, loginSchema, forgotSchema, settingsSchema, bannerSchema } from './schemas.js';
import { DEDUCTED_STATUSES, ORDER_STATUSES, STATUS_LABEL, PAYMENT_LABEL } from './defaults.js';
import { quoteShipping, lookupCep } from './integrations.js';

const now = () => new Date().toISOString();
const D = () => getDb();

/* ======================= Sessão simulada ======================= */
// ATENÇÃO: autenticação só para demonstração (fica no navegador). Em produção o login precisa de backend.
const SESSION_KEY = 'divababy_demo_session';
const DEMO_PASSWORD = 'Demo@2026';
const sess = {
  get() { try { return globalThis.sessionStorage?.getItem(SESSION_KEY) ?? sess.mem; } catch { return sess.mem; } },
  set(v) { sess.mem = v; try { v == null ? globalThis.sessionStorage?.removeItem(SESSION_KEY) : globalThis.sessionStorage?.setItem(SESSION_KEY, v); } catch { /* */ } },
  mem: null,
};
function currentUser() {
  const id = Number(sess.get());
  const u = D().users.find((x) => x.id === id && x.active);
  return u || null;
}
function requireAuth() {
  const u = currentUser();
  if (!u) throw new HttpError(401, 'Faça login para continuar.');
  return u;
}
const pubUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });
function audit(user, action, entity, entityId, details) {
  insert('audit_logs', { user_id: user?.id ?? null, user_name: user?.name ?? null, action, entity, entity_id: entityId == null ? null : String(entityId), details: details || null, ip: 'navegador (demo)', created_at: now() });
}

/* ======================= Produtos ======================= */
const cat = (id) => D().categories.find((c) => c.id === id);
const activeVariants = (pid) => D().product_variants.filter((v) => v.product_id === pid && v.active);
const stockOf = (pid) => activeVariants(pid).reduce((s, v) => s + v.quantity, 0);
function soldOf(pid) {
  const db = D();
  const ok = new Set(db.orders.filter((o) => DEDUCTED_STATUSES.includes(o.status)).map((o) => o.id));
  return db.order_items.filter((i) => i.product_id === pid && ok.has(i.order_id)).reduce((s, i) => s + i.quantity, 0);
}
function imagesOf(pid) {
  return D().product_images.filter((i) => i.product_id === pid).sort((a, b) => a.sort - b.sort || a.id - b.id)
    .map((i) => ({ id: i.id, url: i.url, thumb: i.thumb_url, alt: i.alt, color: i.color, sort: i.sort }));
}
function mapProduct(p) {
  const c = cat(p.category_id);
  const imgs = imagesOf(p.id);
  const cover = imgs.find((i) => !i.color) || imgs[0];
  return {
    id: p.id, slug: p.slug, name: p.name, description: p.description, categoryId: p.category_id, categorySlug: c?.slug,
    categoryName: c?.name, categoryKind: c?.kind, gender: p.gender, priceCents: p.price_cents, promoPriceCents: p.promo_price_cents,
    finalPriceCents: p.promo_price_cents ?? p.price_cents,
    discountPercent: p.promo_price_cents ? Math.round((1 - p.promo_price_cents / p.price_cents) * 100) : 0,
    sizes: p.sizes, colors: p.colors, isActive: p.is_active, isFeatured: p.is_featured, isBestseller: p.is_bestseller,
    isSample: p.is_sample, stock: stockOf(p.id), sold: soldOf(p.id), cover: cover ? { url: cover.url, thumb: cover.thumb } : null, createdAt: p.created_at,
  };
}
const finalPrice = (p) => p.promo_price_cents ?? p.price_cents;
const SORTS = {
  recentes: (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id,
  'menor-preco': (a, b) => finalPrice(a) - finalPrice(b) || a.id - b.id,
  'maior-preco': (a, b) => finalPrice(b) - finalPrice(a) || a.id - b.id,
  'mais-vendidos': (a, b) => Number(b.is_bestseller) - Number(a.is_bestseller) || soldOf(b.id) - soldOf(a.id) || a.id - b.id,
};
function listProducts(f = {}, { admin = false } = {}) {
  let list = D().products.filter((p) => admin || p.is_active);
  if (f.category) list = list.filter((p) => cat(p.category_id)?.slug === f.category);
  if (f.gender === 'menina' || f.gender === 'menino') list = list.filter((p) => p.gender === f.gender || p.gender === 'unissex');
  if (f.q) {
    const t = String(f.q).trim().toLowerCase();
    list = list.filter((p) => `${p.name} ${p.description} ${cat(p.category_id)?.name}`.toLowerCase().includes(t));
  }
  if (f.min) list = list.filter((p) => finalPrice(p) >= Math.round(Number(f.min) * 100));
  if (f.max) list = list.filter((p) => finalPrice(p) <= Math.round(Number(f.max) * 100));
  if (f.size || f.color || f.inStock === '1') {
    list = list.filter((p) => activeVariants(p.id).some((v) => v.quantity > 0 && (!f.size || v.size === String(f.size)) && (!f.color || v.color === f.color)));
  }
  if (f.tag === 'novidades') list = list.filter((p) => p.is_featured);
  if (f.tag === 'promocoes') list = list.filter((p) => p.promo_price_cents != null);
  if (f.ids) { const ids = String(f.ids).split(',').map(Number); list = list.filter((p) => ids.includes(p.id)); }
  const sort = SORTS[f.sort] || (f.tag === 'mais-vendidos' ? SORTS['mais-vendidos'] : SORTS.recentes);
  const limit = Math.min(Math.max(Number(f.limit) || 60, 1), 200);
  return [...list].sort(sort).slice(0, limit).map(mapProduct);
}
function getProduct({ id, slug }, { admin = false } = {}) {
  const p = D().products.find((x) => (id ? x.id === Number(id) : x.slug === slug) && (admin || x.is_active));
  if (!p) return null;
  const out = mapProduct(p);
  out.variants = D().product_variants.filter((v) => v.product_id === p.id)
    .map((v) => ({ id: v.id, size: v.size, color: v.color, colorHex: v.color_hex, sku: v.sku, active: v.active, quantity: v.quantity }));
  out.images = imagesOf(p.id);
  return out;
}
const publicProduct = ({ sold, isSample, ...p }) => p;

/* ======================= Pedidos ======================= */
function checkItems(items) {
  const db = D();
  const grouped = new Map();
  for (const it of items) grouped.set(it.variantId, (grouped.get(it.variantId) || 0) + it.quantity);
  const lines = []; const problems = [];
  for (const [variantId, quantity] of grouped) {
    const v = db.product_variants.find((x) => x.id === variantId);
    const p = v && db.products.find((x) => x.id === v.product_id);
    if (!v || !p || !p.is_active || !v.active) { problems.push({ variantId, available: 0, message: 'Um produto do carrinho não está mais disponível.' }); continue; }
    if (v.quantity < quantity) {
      problems.push({ variantId, available: v.quantity, message: v.quantity === 0
        ? `${p.name} (tam. ${v.size}, ${v.color}) esgotou.` : `${p.name} (tam. ${v.size}, ${v.color}): temos só ${v.quantity} em estoque.` });
      continue;
    }
    lines.push({ variantId, productId: p.id, name: p.name, size: v.size, color: v.color, quantity, unitPriceCents: finalPrice(p) });
  }
  return { lines, problems };
}
export function buildWhatsappMessage(order, items) {
  const c = order.customer_snapshot;
  const L = ['Olá! Gostaria de confirmar meu pedido na Diva Baby.', '', `🧾 Pedido: ${orderCode(order.number)}`, '', '🛍️ Produtos:'];
  for (const it of items) {
    L.push(`- ${it.product_name}`, `  Tamanho: ${it.size === 'U' ? 'Único' : it.size}`, `  Cor: ${it.color}`, `  Quantidade: ${it.quantity}`, `  Valor: ${brl(it.unit_price_cents * it.quantity)}`);
  }
  L.push('', `💰 Subtotal: ${brl(order.subtotal_cents)}`);
  L.push(order.delivery_method === 'envio'
    ? `🚚 Entrega: Envio — frete ${order.shipping_cents == null ? 'a combinar' : brl(order.shipping_cents)}`
    : '🚚 Entrega: Retirar na loja — Floriano');
  if (order.shipping_cents) L.push(`💵 Total: ${brl(order.total_cents)}`);
  L.push(`💳 Pagamento: ${PAYMENT_LABEL[order.payment_method]}`, '', `👤 Cliente: ${c.name}`, `📞 Telefone: ${formatPhone(c.phone)}`);
  if (c.address) {
    const a = c.address;
    L.push(`📍 Endereço: ${a.street}, ${a.number}${a.complement ? ` (${a.complement})` : ''} — ${a.district}, ${a.city}-${a.state}, CEP ${a.cep}`);
  }
  if (order.notes) L.push(`📝 Observação: ${order.notes}`);
  L.push('', 'Aguardo a confirmação. Obrigada!');
  return L.join('\n');
}
const waUrl = (n, t) => `https://wa.me/${onlyDigits(n)}?text=${encodeURIComponent(t)}`;

function createOrder(input) {
  const db = D();
  const s = db.settings;
  if (!s.payments[input.payment]) throw new HttpError(400, 'Forma de pagamento indisponível.');
  return transaction(() => {
    const { lines, problems } = checkItems(input.items);
    if (problems.length) throw new HttpError(409, problems[0].message, problems);
    const subtotal = lines.reduce((t, l) => t + l.unitPriceCents * l.quantity, 0);
    let shippingCents = 0; let shippingLabel = 'Retirada na loja';
    const a = input.delivery.method === 'envio' ? input.delivery.address : null;
    if (a) {
      const q = quoteShipping({ cep: a.cep, subtotalCents: subtotal, settings: s });
      if (q.error) throw new HttpError(400, q.error);
      shippingCents = q.cents; shippingLabel = q.label;
    }
    const address = a ? { ...a, cep: a.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2') } : null;
    let c = db.customers.find((x) => x.phone === input.customer.phone);
    if (c) Object.assign(c, { name: input.customer.name, address: address || c.address, consent_at: now(), anonymized_at: null });
    else c = insert('customers', { name: input.customer.name, phone: input.customer.phone, address, consent_at: now(), anonymized_at: null, created_at: now() });
    db.orderNumber += 1;
    const order = insert('orders', {
      number: db.orderNumber, customer_id: c.id, status: 'novo', delivery_method: input.delivery.method, shipping_cents: shippingCents,
      shipping_label: shippingLabel, payment_method: input.payment, payment_status: 'pendente', payment_ref: null,
      subtotal_cents: subtotal, total_cents: subtotal + (shippingCents || 0),
      customer_snapshot: { name: input.customer.name, phone: input.customer.phone, address }, notes: input.notes || null,
      stock_deducted_at: null, stock_restored_at: null, created_at: now(), updated_at: now(),
    });
    const items = lines.map((l) => insert('order_items', { order_id: order.id, product_id: l.productId, variant_id: l.variantId,
      product_name: l.name, size: l.size, color: l.color, quantity: l.quantity, unit_price_cents: l.unitPriceCents }));
    insert('order_status_history', { order_id: order.id, status: 'novo', note: 'Pedido feito pela loja virtual', user_id: null, created_at: now() });
    const message = buildWhatsappMessage(order, items);
    return {
      number: order.number, code: orderCode(order.number), totalCents: order.total_cents,
      shippingPending: order.delivery_method === 'envio' && order.shipping_cents == null, message, whatsappUrl: waUrl(s.store.whatsapp, message),
    };
  });
}

/** Regras de estoque: baixa uma única vez ao confirmar; devolve uma única vez ao cancelar; cancelado não reabre. */
export function changeStatus(orderId, status, user, note, at = now()) {
  if (!ORDER_STATUSES.includes(status)) throw new HttpError(400, 'Status inválido.');
  const db = D();
  const order = db.orders.find((o) => o.id === Number(orderId));
  if (!order) throw new HttpError(404, 'Pedido não encontrado.');
  if (order.status === status) return { order, message: 'O pedido já está neste status.' };
  if (order.status === 'cancelado') throw new HttpError(409, 'Pedido cancelado não pode ser reaberto. Crie um novo pedido.');
  if (status === 'novo' && order.stock_deducted_at) throw new HttpError(409, 'Este pedido já teve baixa de estoque. Para desfazer, cancele o pedido.');
  const items = db.order_items.filter((i) => i.order_id === order.id);
  const notes = [];
  const move = (it, v, delta, reason, txt) => insert('inventory_movements', { variant_id: v.id, product_name: it.product_name, size: it.size, color: it.color,
    delta, balance_after: v.quantity, reason, order_id: order.id, user_id: user?.id ?? null, note: txt, created_at: at });
  const alreadyMoved = (reason) => db.inventory_movements.some((m) => m.order_id === order.id && m.reason === reason);

  if (DEDUCTED_STATUSES.includes(status) && !order.stock_deducted_at && !alreadyMoved('venda')) {
    for (const it of items) {
      const v = db.product_variants.find((x) => x.id === it.variant_id);
      if (v && v.quantity < it.quantity) {
        throw new HttpError(409, `Estoque insuficiente de ${it.product_name} (tam. ${it.size}, ${it.color}). Ajuste o estoque antes de confirmar.`);
      }
    }
    for (const it of items) {
      const v = db.product_variants.find((x) => x.id === it.variant_id);
      if (!v) continue;
      v.quantity -= it.quantity; v.updated_at = at;
      move(it, v, -it.quantity, 'venda', `Pedido ${orderCode(order.number)}`);
    }
    order.stock_deducted_at = at;
    notes.push('estoque baixado');
  }
  if (status === 'cancelado' && order.stock_deducted_at && !order.stock_restored_at && !alreadyMoved('cancelamento')) {
    for (const it of items) {
      const v = db.product_variants.find((x) => x.id === it.variant_id);
      if (!v) continue;
      v.quantity += it.quantity; v.updated_at = at;
      move(it, v, it.quantity, 'cancelamento', `Cancelamento do pedido ${orderCode(order.number)}`);
    }
    order.stock_restored_at = at;
    notes.push('estoque devolvido');
  }
  order.status = status;
  order.updated_at = at;
  insert('order_status_history', { order_id: order.id, status, note: [note, ...notes].filter(Boolean).join(' · ') || null, user_id: user?.id ?? null, created_at: at });
  return { order, message: `Status alterado para ${STATUS_LABEL[status]}${notes.length ? ` (${notes.join(', ')})` : ''}.` };
}
registerChangeStatus(changeStatus);

function orderDetail(id) {
  const db = D();
  const o = db.orders.find((x) => x.id === Number(id));
  if (!o) return null;
  const items = db.order_items.filter((i) => i.order_id === o.id).map((it) => {
    const p = db.products.find((x) => x.id === it.product_id);
    const imgs = it.product_id ? imagesOf(it.product_id) : [];
    const im = imgs.find((x) => x.color === it.color) || imgs.find((x) => !x.color);
    return { ...it, slug: p?.slug, thumb: im?.thumb || null };
  });
  const history = db.order_status_history.filter((h) => h.order_id === o.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id)
    .map((h) => ({ status: h.status, note: h.note, created_at: h.created_at, user_name: db.users.find((u) => u.id === h.user_id)?.name || null }));
  return { ...o, code: orderCode(o.number), items, history, message: buildWhatsappMessage(o, items) };
}

/* ======================= Utilidades do painel ======================= */
const OFFSET = -3 * 3600e3; // Piauí, UTC-3
function startOf(unit) {
  const l = new Date(Date.now() + OFFSET);
  return new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), unit === 'month' ? 1 : l.getUTCDate()) - OFFSET);
}
const isDeducted = (o) => DEDUCTED_STATUSES.includes(o.status);
const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
function anonymize(c) {
  const db = D();
  Object.assign(c, { name: 'Cliente removida', phone: `anon-${c.id}-${Math.random().toString(16).slice(2, 8)}`, address: null, anonymized_at: now() });
  db.orders.filter((o) => o.customer_id === c.id).forEach((o) => { o.customer_snapshot = { name: 'Cliente removida', phone: '', address: null }; o.notes = null; });
}
function mapBanner(b, admin) {
  const out = { id: b.id, title: b.title, subtitle: b.subtitle, ctaLabel: b.cta_label, ctaLink: b.cta_link, imageUrl: b.image_url, background: b.background };
  return admin ? { ...out, active: b.active, sort: b.sort } : out;
}
function publicSettings(s) {
  return {
    store: s.store, theme: s.theme, pages: s.pages,
    shipping: { mode: s.shipping.mode, freeAbove: s.shipping.freeAbove, pickupNote: s.shipping.pickupNote },
    payments: { pix: s.payments.pix, cartao: s.payments.cartao, combinar: s.payments.combinar, note: s.payments.note },
    integrations: { cepLookup: s.integrations.cepLookup },
  };
}
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const merge = (a, b) => { if (!isObj(a) || !isObj(b)) return b === undefined ? a : b; const o = { ...a }; for (const k of Object.keys(b)) o[k] = merge(a[k], b[k]); return o; };
const requireAdmin = (u) => { if (u.role !== 'admin') throw new HttpError(403, 'Seu usuário não tem permissão para isso.'); };

/* ======================= Rotas ======================= */
const routes = [];
const on = (method, path, fn) => {
  const keys = [];
  const re = new RegExp(`^${path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}$`);
  routes.push({ method, re, keys, fn });
};

// ---- Loja (pública)
on('GET', '/settings', () => publicSettings(D().settings));
on('GET', '/banners', () => D().banners.filter((b) => b.active).sort((a, b) => a.sort - b.sort || a.id - b.id).map((b) => mapBanner(b)));
on('GET', '/categories', () => D().categories.sort((a, b) => a.sort - b.sort).map((c) => ({
  id: c.id, slug: c.slug, name: c.name, description: c.description, kind: c.kind, imageUrl: c.image_url, color: c.color,
  productCount: D().products.filter((p) => p.category_id === c.id && p.is_active).length,
})));
on('GET', '/products', ({ query }) => listProducts(query).map(publicProduct));
on('GET', '/products/:slug', ({ params }) => {
  const p = getProduct({ slug: params.slug });
  if (!p) throw new HttpError(404, 'Produto não encontrado.');
  const related = D().products.filter((x) => x.is_active && x.id !== p.id && (x.category_id === p.categoryId || x.gender === p.gender))
    .sort((a, b) => Number(b.category_id === p.categoryId) - Number(a.category_id === p.categoryId) || Number(stockOf(b.id) > 0) - Number(stockOf(a.id) > 0) || b.created_at.localeCompare(a.created_at))
    .slice(0, 4).map((x) => publicProduct(mapProduct(x)));
  const product = publicProduct(p);
  product.variants = p.variants.filter((v) => v.active).map(({ sku, active, ...v }) => ({ ...v, quantity: Math.min(v.quantity, 10) }));
  return { product, related };
});
on('POST', '/cart/validate', ({ body }) => {
  const { items } = parse(z.object({ items: cartItems }), body);
  const r = checkItems(items);
  return { ok: !r.problems.length, ...r };
});
on('POST', '/shipping/quote', ({ body }) => {
  const q = quoteShipping({ cep: body?.cep, subtotalCents: Number(body?.subtotalCents) || 0, settings: D().settings });
  if (q.error) throw new HttpError(400, q.error);
  return q;
});
on('GET', '/cep/:cep', async ({ params }) => {
  if (!D().settings.integrations.cepLookup) throw new HttpError(404, 'Consulta de CEP desativada.');
  const r = await lookupCep(params.cep).catch(() => ({ error: 'Não foi possível consultar o CEP agora.' }));
  if (r.error) throw new HttpError(400, r.error);
  return r;
});
on('POST', '/orders', ({ body }) => ({ status: 201, data: createOrder(parse(orderSchema, body)) }));
on('POST', '/orders/lookup', ({ body }) => {
  const { number, phone } = parse(z.object({ number: z.string(), phone: z.string() }), body);
  const db = D();
  const o = db.orders.find((x) => x.number === Number(onlyDigits(number)) && x.customer_snapshot.phone === onlyDigits(phone));
  if (!o) throw new HttpError(404, 'Pedido não encontrado. Confira o número e o telefone usados na compra.');
  return { code: orderCode(o.number), status: o.status, statusLabel: STATUS_LABEL[o.status], totalCents: o.total_cents, delivery: o.delivery_method,
    createdAt: o.created_at, updatedAt: o.updated_at,
    items: db.order_items.filter((i) => i.order_id === o.id).map((i) => ({ name: i.product_name, size: i.size, color: i.color, quantity: i.quantity })) };
});

// ---- Login (simulado)
let attempts = { n: 0, t: Date.now() };
on('POST', '/auth/login', ({ body }) => {
  if (Date.now() - attempts.t > 15 * 60e3) attempts = { n: 0, t: Date.now() };
  if (++attempts.n > 10) throw new HttpError(429, 'Muitas tentativas de login. Aguarde 15 minutos.');
  const { email, password } = parse(loginSchema, body);
  const u = D().users.find((x) => x.email === email && x.active);
  if (!u || password !== DEMO_PASSWORD) throw new HttpError(401, 'E-mail ou senha incorretos.');
  attempts = { n: 0, t: Date.now() };
  sess.set(String(u.id));
  audit(u, 'login', 'usuario', u.id);
  save();
  return pubUser(u);
});
on('POST', '/auth/logout', () => { sess.set(null); return { ok: true }; });
on('GET', '/auth/session', () => { const u = currentUser(); return { user: u ? pubUser(u) : null }; });
on('GET', '/auth/me', () => pubUser(requireAuth()));
on('POST', '/auth/forgot-password', ({ body }) => {
  parse(forgotSchema, body);
  return { ok: true, message: 'Na demonstração não há envio de e-mail. Na versão publicada, o link de nova senha chega por e-mail.' };
});
on('POST', '/auth/reset-password', () => { throw new HttpError(400, 'Recuperação de senha indisponível na demonstração.'); });

// ---- Painel
on('GET', '/admin/dashboard', () => {
  requireAuth();
  const db = D(); const s = db.settings;
  const today = startOf('day').toISOString(); const month = startOf('month').toISOString();
  const orders = db.orders;
  const from = new Date(new Date(today).getTime() - 13 * 864e5);
  const days = Array.from({ length: 14 }, (_, i) => {
    const a = new Date(from.getTime() + i * 864e5); const b = new Date(a.getTime() + 864e5);
    const sel = orders.filter((o) => isDeducted(o) && new Date(o.created_at) >= a && new Date(o.created_at) < b);
    return { label: new Date(a.getTime() - OFFSET).toISOString().slice(5, 10).split('-').reverse().join('/'), cents: sum(sel, (o) => o.total_cents), orders: sel.length };
  });
  const ok = new Set(orders.filter(isDeducted).map((o) => o.id));
  const tops = new Map();
  db.order_items.filter((i) => ok.has(i.order_id)).forEach((i) => {
    const k = i.product_id ?? i.product_name; const t = tops.get(k) || { product_id: i.product_id, name: i.product_name, qty: 0, cents: 0 };
    t.qty += i.quantity; t.cents += i.quantity * i.unit_price_cents; tops.set(k, t);
  });
  const th = s.inventory.lowStockThreshold;
  const low = db.product_variants.filter((v) => v.active && v.quantity <= th && db.products.find((p) => p.id === v.product_id)?.is_active)
    .map((v) => ({ product_id: v.product_id, name: db.products.find((p) => p.id === v.product_id).name, size: v.size, color: v.color, quantity: v.quantity }))
    .sort((a, b) => a.quantity - b.quantity || a.name.localeCompare(b.name));
  const byStatus = {};
  orders.forEach((o) => { byStatus[o.status] = (byStatus[o.status] || 0) + 1; });
  return {
    kpis: {
      orders_today: orders.filter((o) => o.created_at >= today).length, orders_month: orders.filter((o) => o.created_at >= month).length,
      sold_month: sum(orders.filter((o) => o.created_at >= month && isDeducted(o)), (o) => o.total_cents),
      sold_today: sum(orders.filter((o) => o.created_at >= today && isDeducted(o)), (o) => o.total_cents),
      sold_total: sum(orders.filter(isDeducted), (o) => o.total_cents), pending: orders.filter((o) => o.status === 'novo').length,
      products_active: db.products.filter((p) => p.is_active).length, products_total: db.products.length,
      customers: db.customers.filter((c) => !c.anonymized_at).length, low_stock: low.length,
    },
    days, topProducts: [...tops.values()].sort((a, b) => b.qty - a.qty || b.cents - a.cents).slice(0, 5),
    lowStock: low.slice(0, 50), lowStockThreshold: th,
    latestOrders: [...orders].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6)
      .map((o) => ({ id: o.id, number: o.number, status: o.status, total_cents: o.total_cents, customer: o.customer_snapshot.name, created_at: o.created_at, code: orderCode(o.number) })),
    byStatus,
  };
});
on('GET', '/admin/categories', () => { requireAuth(); return D().categories.map(({ id, slug, name, kind }) => ({ id, slug, name, kind })); });
on('GET', '/admin/products', ({ query }) => { requireAuth(); return listProducts({ ...query, sort: query.sort || 'recentes', limit: 200 }, { admin: true }); });
on('GET', '/admin/products/:id', ({ params }) => {
  requireAuth();
  const p = getProduct({ id: params.id }, { admin: true });
  if (!p) throw new HttpError(404, 'Produto não encontrado.');
  return p;
});
on('POST', '/admin/products', ({ body }) => {
  const u = requireAuth();
  const data = parse(productSchema, body);
  const id = transaction(() => { const pid = saveProductRows(null, data, u); audit(u, 'criar', 'produto', pid, { nome: data.name }); return pid; });
  return { status: 201, data: getProduct({ id }, { admin: true }) };
});
on('PUT', '/admin/products/:id', ({ params, body }) => {
  const u = requireAuth();
  const data = parse(productSchema, body);
  const id = Number(params.id);
  if (!D().products.some((p) => p.id === id)) throw new HttpError(404, 'Produto não encontrado.');
  transaction(() => { saveProductRows(id, data, u); audit(u, 'editar', 'produto', id, { nome: data.name }); });
  return getProduct({ id }, { admin: true });
});
on('PATCH', '/admin/products/:id/active', ({ params, body }) => {
  const u = requireAuth();
  const { active } = parse(z.object({ active: z.boolean() }), body);
  const p = D().products.find((x) => x.id === Number(params.id));
  if (!p) throw new HttpError(404, 'Produto não encontrado.');
  transaction(() => { p.is_active = active; p.updated_at = now(); audit(u, active ? 'ativar' : 'desativar', 'produto', p.id, { nome: p.name }); });
  return { ok: true, active };
});
on('DELETE', '/admin/products/:id', ({ params }) => {
  const u = requireAuth();
  const id = Number(params.id); const db = D();
  const p = db.products.find((x) => x.id === id);
  if (!p) throw new HttpError(404, 'Produto não encontrado.');
  return transaction(() => {
    if (db.order_items.some((i) => i.product_id === id)) {
      p.is_active = false; audit(u, 'arquivar', 'produto', id);
      return { archived: true, message: 'Este produto tem pedidos, então foi arquivado (desativado) para manter o histórico.' };
    }
    const vids = new Set(db.product_variants.filter((v) => v.product_id === id).map((v) => v.id));
    db.products = db.products.filter((x) => x.id !== id);
    db.product_images = db.product_images.filter((x) => x.product_id !== id);
    db.product_variants = db.product_variants.filter((x) => x.product_id !== id);
    db.inventory_movements.forEach((m) => { if (vids.has(m.variant_id)) m.variant_id = null; });
    audit(u, 'excluir', 'produto', id);
    return { deleted: true, message: 'Produto excluído.' };
  });
});

on('GET', '/admin/orders', ({ query }) => {
  requireAuth();
  const db = D();
  let list = [...db.orders];
  if (ORDER_STATUSES.includes(query.status)) list = list.filter((o) => o.status === query.status);
  if (query.q) {
    const q = String(query.q).trim().toLowerCase(); const n = Number(onlyDigits(q));
    list = list.filter((o) => o.customer_snapshot.name.toLowerCase().includes(q) || (o.customer_snapshot.phone || '').includes(q) || (n && o.number === n));
  }
  const counts = {};
  db.orders.forEach((o) => { counts[o.status] = (counts[o.status] || 0) + 1; });
  return {
    orders: list.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 300).map((o) => ({
      id: o.id, number: o.number, status: o.status, total_cents: o.total_cents, subtotal_cents: o.subtotal_cents, payment_method: o.payment_method,
      delivery_method: o.delivery_method, created_at: o.created_at, customer: o.customer_snapshot.name, phone: o.customer_snapshot.phone, code: orderCode(o.number),
      products: db.order_items.filter((i) => i.order_id === o.id).map((i) => `${i.quantity}x ${i.product_name} (${i.size}, ${i.color})`).join('; '),
    })),
    counts,
  };
});
on('GET', '/admin/orders/:id', ({ params }) => {
  requireAuth();
  const o = orderDetail(params.id);
  if (!o) throw new HttpError(404, 'Pedido não encontrado.');
  return o;
});
on('PATCH', '/admin/orders/:id/status', ({ params, body }) => {
  const u = requireAuth();
  const { status, note } = parse(z.object({ status: z.enum(ORDER_STATUSES), note: z.string().trim().max(200).optional() }), body);
  return transaction(() => { const r = changeStatus(params.id, status, u, note); audit(u, 'alterar status', 'pedido', params.id, { status }); return r; });
});

on('GET', '/admin/inventory', ({ query }) => {
  requireAuth();
  const db = D(); const th = db.settings.inventory.lowStockThreshold;
  let rows = db.product_variants.filter((v) => v.active).map((v) => {
    const p = db.products.find((x) => x.id === v.product_id);
    return { variant_id: v.id, sku: v.sku, size: v.size, color: v.color, color_hex: v.color_hex, quantity: v.quantity, updated_at: v.updated_at,
      product_id: p.id, name: p.name, is_active: p.is_active, category: cat(p.category_id)?.name, product_total: stockOf(p.id) };
  });
  if (query.filter === 'baixo') rows = rows.filter((r) => r.quantity > 0 && r.quantity <= th);
  if (query.filter === 'sem-estoque') rows = rows.filter((r) => r.quantity === 0);
  if (query.q) rows = rows.filter((r) => r.name.toLowerCase().includes(String(query.q).toLowerCase()));
  rows.sort((a, b) => a.name.localeCompare(b.name) || a.color.localeCompare(b.color) || a.variant_id - b.variant_id);
  const act = db.product_variants.filter((v) => v.active && db.products.find((p) => p.id === v.product_id)?.is_active);
  return { rows, threshold: th, summary: {
    zero: act.filter((v) => v.quantity === 0).length, low: act.filter((v) => v.quantity > 0 && v.quantity <= th).length,
    sold_out_products: db.products.filter((p) => p.is_active && stockOf(p.id) === 0).length,
  } };
});
on('POST', '/admin/inventory/adjust', ({ body }) => {
  const u = requireAuth();
  const a = parse(adjustSchema, body);
  const db = D();
  const v = db.product_variants.find((x) => x.id === a.variantId);
  if (!v) throw new HttpError(404, 'Variação não encontrada.');
  const next = a.mode === 'entrada' ? v.quantity + a.quantity : a.mode === 'saida' ? v.quantity - a.quantity : a.quantity;
  if (next < 0) throw new HttpError(400, `Não dá para tirar ${a.quantity}: há só ${v.quantity} em estoque.`);
  const delta = next - v.quantity;
  if (!delta) return { quantity: next, unchanged: true };
  return transaction(() => {
    v.quantity = next; v.updated_at = now();
    insert('inventory_movements', { variant_id: v.id, product_name: db.products.find((p) => p.id === v.product_id).name, size: v.size, color: v.color,
      delta, balance_after: next, reason: a.mode === 'entrada' ? 'entrada' : 'ajuste', order_id: null, user_id: u.id, note: a.note, created_at: now() });
    audit(u, 'ajustar estoque', 'variacao', v.id, { modo: a.mode, quantidade: a.quantity, motivo: a.note });
    return { quantity: next, delta };
  });
});
on('GET', '/admin/inventory/movements', ({ query }) => {
  requireAuth();
  const db = D();
  return db.inventory_movements.filter((m) => !query.variantId || m.variant_id === Number(query.variantId))
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id).slice(0, 200)
    .map((m) => {
      const o = m.order_id ? db.orders.find((x) => x.id === m.order_id) : null;
      return { ...m, user_name: db.users.find((x) => x.id === m.user_id)?.name || null, order_code: o ? orderCode(o.number) : null };
    });
});

on('GET', '/admin/customers', ({ query }) => {
  requireAuth();
  const db = D();
  let list = db.customers;
  if (query.q) { const q = String(query.q).toLowerCase(); list = list.filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q)); }
  return list.map((c) => {
    const os = db.orders.filter((o) => o.customer_id === c.id);
    const dates = os.map((o) => o.created_at).sort();
    return { id: c.id, name: c.name, phone: c.phone, address: c.address, anonymized_at: c.anonymized_at, created_at: c.created_at,
      first_order: dates[0] || null, last_order: dates.at(-1) || null, orders: os.filter((o) => o.status !== 'cancelado').length,
      spent_cents: sum(os.filter(isDeducted), (o) => o.total_cents) };
  }).sort((a, b) => (b.last_order || '').localeCompare(a.last_order || ''));
});
on('GET', '/admin/customers/:id', ({ params }) => {
  const u = requireAuth();
  const db = D();
  const c = db.customers.find((x) => x.id === Number(params.id));
  if (!c) throw new HttpError(404, 'Cliente não encontrada.');
  audit(u, 'visualizar', 'cliente', c.id); save();
  return { ...c, orders: db.orders.filter((o) => o.customer_id === c.id).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((o) => ({
    id: o.id, number: o.number, status: o.status, total_cents: o.total_cents, payment_method: o.payment_method, delivery_method: o.delivery_method,
    created_at: o.created_at, code: orderCode(o.number),
    items: db.order_items.filter((i) => i.order_id === o.id).map((i) => ({ name: i.product_name, size: i.size, color: i.color, quantity: i.quantity })),
  })) };
});
on('POST', '/admin/customers/:id/anonymize', ({ params }) => {
  const u = requireAuth(); requireAdmin(u);
  const c = D().customers.find((x) => x.id === Number(params.id));
  if (!c) throw new HttpError(404, 'Cliente não encontrada.');
  transaction(() => { anonymize(c); audit(u, 'anonimizar (LGPD)', 'cliente', c.id); });
  return { ok: true };
});
on('POST', '/admin/customers/retention', () => {
  const u = requireAuth(); requireAdmin(u);
  const db = D(); const months = db.settings.privacy.retentionMonths;
  const limit = new Date(); limit.setMonth(limit.getMonth() - months);
  const old = db.customers.filter((c) => !c.anonymized_at && (db.orders.filter((o) => o.customer_id === c.id).map((o) => o.created_at).sort().at(-1) || c.created_at) < limit.toISOString());
  transaction(() => { old.forEach(anonymize); audit(u, 'aplicar retenção', 'cliente', null, { meses: months, anonimizadas: old.length }); });
  return { ok: true, anonymized: old.length, months };
});

on('GET', '/admin/settings', () => { requireAuth(); return D().settings; });
on('PUT', '/admin/settings', ({ body }) => {
  const u = requireAuth(); requireAdmin(u);
  const data = parse(settingsSchema, body);
  return transaction(() => {
    const db = D();
    for (const [k, v] of Object.entries(data)) if (v !== undefined) db.settings[k] = merge(db.settings[k], v);
    audit(u, 'alterar', 'configuracoes', null, { secoes: Object.keys(data) });
    return db.settings;
  });
});
on('POST', '/admin/demo/reset', () => { requireAdmin(requireAuth()); resetDemo(); return { ok: true }; });

on('GET', '/admin/banners', () => { requireAuth(); return D().banners.sort((a, b) => a.sort - b.sort || a.id - b.id).map((b) => mapBanner(b, true)); });
on('POST', '/admin/banners', ({ body }) => {
  const u = requireAuth(); requireAdmin(u);
  const b = parse(bannerSchema, body);
  const row = transaction(() => {
    const r = insert('banners', { title: b.title, subtitle: b.subtitle, cta_label: b.ctaLabel, cta_link: b.ctaLink, image_url: b.imageUrl || null, background: b.background, active: b.active, sort: b.sort });
    audit(u, 'criar', 'banner', r.id); return r;
  });
  return { status: 201, data: { id: row.id } };
});
on('PUT', '/admin/banners/:id', ({ params, body }) => {
  const u = requireAuth(); requireAdmin(u);
  const b = parse(bannerSchema, body);
  const row = D().banners.find((x) => x.id === Number(params.id));
  if (!row) throw new HttpError(404, 'Banner não encontrado.');
  transaction(() => {
    Object.assign(row, { title: b.title, subtitle: b.subtitle, cta_label: b.ctaLabel, cta_link: b.ctaLink, image_url: b.imageUrl || null, background: b.background, active: b.active, sort: b.sort });
    audit(u, 'editar', 'banner', row.id);
  });
  return { ok: true };
});
on('DELETE', '/admin/banners/:id', ({ params }) => {
  const u = requireAuth(); requireAdmin(u);
  transaction(() => { D().banners = D().banners.filter((b) => b.id !== Number(params.id)); audit(u, 'excluir', 'banner', params.id); });
  return { ok: true };
});

// Upload: na demo a imagem (já reduzida no navegador) fica guardada no próprio navegador
on('POST', '/admin/uploads', ({ body }) => {
  const u = requireAuth();
  const { dataUrl } = parse(z.object({ dataUrl: z.string().max(7_000_000) }), body);
  const m = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new HttpError(400, 'Envie uma imagem PNG, JPG ou WEBP.');
  const head = atob(m[2].slice(0, 24));
  const hex = [...head].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  if (!(hex.startsWith('89504e47') || hex.startsWith('ffd8ff') || hex.slice(16, 24) === '57454250')) throw new HttpError(400, 'O arquivo não é uma imagem válida.');
  if (dataUrl.length > 900_000) throw new HttpError(413, 'Imagem grande demais para a demonstração (o navegador guarda até ~600 KB por foto).');
  audit(u, 'enviar', 'imagem', null); save();
  return { status: 201, data: { url: dataUrl } };
});
on('GET', '/admin/audit', () => {
  requireAdmin(requireAuth());
  return [...D().audit_logs].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id).slice(0, 300);
});

/* ======================= Roteador ======================= */
export async function handle(method, url, body) {
  const u = new URL(url, 'http://demo.local');
  const path = u.pathname.replace(/^\/api/, '') || '/';
  const query = Object.fromEntries(u.searchParams);
  for (const r of routes) {
    if (r.method !== method.toUpperCase()) continue;
    const m = r.re.exec(path);
    if (!m) continue;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    getDb();
    const out = await r.fn({ params, query, body });
    if (out && typeof out === 'object' && 'status' in out && 'data' in out && Object.keys(out).length === 2) return out;
    return { status: 200, data: out };
  }
  throw new HttpError(404, 'Rota não encontrada.');
}
