// "Banco de dados" da DEMONSTRAÇÃO — fica salvo no próprio navegador (localStorage).
// Não existe servidor: cada pessoa que abre a demo tem a sua cópia dos dados.
// Para voltar ao estado inicial: Painel → Configurações → "Restaurar dados de demonstração".
import { DEFAULT_SETTINGS, DEDUCTED_STATUSES } from './defaults.js';
import { slugify } from './utils.js';

const KEY = 'divababy_demo_db_v1';

// localStorage no navegador; memória nos testes automatizados
const mem = new Map();
const storage = {
  get(k) { try { return globalThis.localStorage ? localStorage.getItem(k) : mem.get(k) ?? null; } catch { return mem.get(k) ?? null; } },
  set(k, v) {
    if (globalThis.localStorage) localStorage.setItem(k, v); // pode lançar QuotaExceededError
    else mem.set(k, v);
  },
  remove(k) { try { globalThis.localStorage?.removeItem(k); } catch { /* */ } mem.delete(k); },
};

let db = null;
const now = () => new Date().toISOString();

function empty() {
  return {
    version: 1, seq: {}, orderNumber: 0,
    users: [], categories: [], products: [], product_images: [], product_variants: [],
    customers: [], orders: [], order_items: [], order_status_history: [], inventory_movements: [],
    banners: [], audit_logs: [], settings: {},
  };
}
export const nextId = (table) => { db.seq[table] = (db.seq[table] || 0) + 1; return db.seq[table]; };
export function insert(table, row) { const r = { id: nextId(table), ...row }; db[table].push(r); return r; }

export function getDb() {
  if (db) return db;
  const raw = storage.get(KEY);
  if (raw) {
    try { db = JSON.parse(raw); return db; } catch { /* dados corrompidos: recria */ }
  }
  db = empty();
  seed();
  save();
  return db;
}
export function save() {
  try {
    storage.set(KEY, JSON.stringify(db));
  } catch {
    const e = new Error('O espaço do navegador para a demonstração acabou. Remova algumas fotos enviadas ou restaure os dados de demonstração.');
    e.status = 507;
    throw e;
  }
}
export function resetDemo() {
  storage.remove(KEY);
  db = null;
  return getDb();
}
/** Executa várias alterações como uma "transação": se algo falhar, nada é gravado. */
export function transaction(fn) {
  const backup = JSON.stringify(db);
  try {
    const out = fn();
    save();
    return out;
  } catch (e) {
    db = JSON.parse(backup);
    throw e;
  }
}

/* ======================= Produtos (usado pelo seed e pelo painel) ======================= */
export function saveProductRows(id, data, user) {
  const slugBase = slugify(data.name) || 'produto';
  let slug = slugBase;
  for (let i = 2; db.products.some((p) => p.slug === slug && p.id !== id); i++) slug = `${slugBase}-${i}`;
  const fields = {
    slug, name: data.name, description: data.description || '', category_id: data.categoryId, gender: data.gender,
    price_cents: data.priceCents, promo_price_cents: data.promoPriceCents ?? null, sizes: data.sizes, colors: data.colors,
    is_active: data.isActive, is_featured: data.isFeatured, is_bestseller: data.isBestseller, updated_at: now(),
  };
  let p;
  if (id) {
    p = db.products.find((x) => x.id === id);
    Object.assign(p, fields);
  } else {
    p = insert('products', { ...fields, is_sample: false, created_at: now() });
  }
  db.product_images = db.product_images.filter((im) => im.product_id !== p.id);
  data.images.forEach((im, i) => insert('product_images', {
    product_id: p.id, url: im.url, thumb_url: im.thumb || null, alt: im.alt || data.name, color: im.color || null, sort: i,
  }));

  const existing = db.product_variants.filter((v) => v.product_id === p.id);
  const wanted = new Map((data.stock || []).map((s) => [`${s.size}|${s.color}`, s.quantity]));
  const keep = new Set();
  for (const size of data.sizes) {
    for (const color of data.colors) {
      const qty = wanted.get(`${size}|${color.name}`) ?? 0;
      let v = existing.find((x) => x.size === size && x.color === color.name);
      if (!v) {
        v = insert('product_variants', {
          product_id: p.id, size, color: color.name, color_hex: color.hex, active: true, quantity: 0, updated_at: now(),
          sku: `DB${String(p.id).padStart(4, '0')}-${slugify(color.name).toUpperCase().slice(0, 6)}-${size}`,
        });
      } else {
        v.color_hex = color.hex;
        v.active = true;
      }
      keep.add(v.id);
      const delta = qty - v.quantity;
      if (delta !== 0) {
        v.quantity = qty;
        v.updated_at = now();
        insert('inventory_movements', {
          variant_id: v.id, product_name: data.name, size, color: color.name, delta, balance_after: qty,
          reason: id ? 'ajuste' : 'cadastro', order_id: null, user_id: user?.id ?? null,
          note: id ? 'Ajuste pela edição do produto' : 'Estoque inicial', created_at: now(),
        });
      }
    }
  }
  for (const v of existing) if (!keep.has(v.id)) { v.active = false; v.quantity = 0; }
  return p.id;
}

/* ======================= Dados de demonstração (fictícios) ======================= */
const C = {
  vermelho: { name: 'Vermelho', hex: '#C8333B' }, amarelo: { name: 'Amarelo', hex: '#F2D94E' },
  verde: { name: 'Verde', hex: '#2E9E5B' }, rosa: { name: 'Rosa', hex: '#EFA8AC' }, lilas: { name: 'Lilás', hex: '#CDB8E8' },
  branco: { name: 'Branco', hex: '#FAF7F2' }, bege: { name: 'Bege', hex: '#E7D5BF' }, menta: { name: 'Menta', hex: '#AED7C7' },
  azul: { name: 'Azul bebê', hex: '#A9D2EE' }, marinho: { name: 'Azul-marinho', hex: '#3D4F7C' }, cinza: { name: 'Cinza', hex: '#BFC4CC' },
  dourado: { name: 'Dourado', hex: '#D9BE7A' }, perola: { name: 'Pérola', hex: '#EFE6D8' },
};
const ROUPA = ['1', '2', '4', '6', '8', '10', '12'];
const img = (name, color) => ({ url: `/images/produtos/${name}.webp`, thumb: `/images/produtos/${name}-p.webp`, color: color || null });
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));

const CATEGORIES = [
  ['vestidos', 'Vestidos', 'roupa', '#FBE3E4', 'Vestidos, conjuntos e macaquinhos para todas as ocasiões.', '/images/produtos/bordado-vermelho-2-p.webp'],
  ['calcados-meninas', 'Calçados meninas', 'calcado', '#F1E8F7', 'Sapatilhas, sandálias e tênis delicados.', null],
  ['calcados-meninos', 'Calçados meninos', 'calcado', '#E3F1F7', 'Tênis, sandálias e sapatinhos confortáveis.', null],
  ['acessorios', 'Acessórios', 'acessorio', '#FBF1DC', 'Laços, tiaras e bolsinhas para completar o look.', '/images/produtos/colete-amarelo-3-p.webp'],
  ['moda-praia', 'Moda praia', 'roupa', '#E2F2EC', 'Maiôs, biquínis, sungas e conjuntos para o sol.', null],
];
// [categoria, nome, gênero, preço, promo, cores, tamanhos, destaque, mais vendido, imagens, descrição]
const PRODUCTS = [
  ['vestidos', 'Vestido Bebê Poá com Calcinha', 'menina', 139.9, null, [C.vermelho], ['1', '2', '4'], true, true,
    [img('poa-vermelho-1'), img('poa-vermelho-2'), img('poa-vermelho-3')],
    'Vestidinho de poá com mangas de babado, acabamento em pompom, laço frontal e calcinha combinando. Fotos ilustrativas.'],
  ['vestidos', 'Vestido Bordado Casinha de Abelha', 'menina', 159.9, 139.9, [C.amarelo, C.vermelho], ['1', '2', '4', '6', '8'], true, true,
    [img('bordado-dupla'), img('bordado-amarelo-1', 'Amarelo'), img('bordado-amarelo-2', 'Amarelo'), img('bordado-vermelho-1', 'Vermelho'), img('bordado-vermelho-2', 'Vermelho')],
    'Vestido com pala bordada em casinha de abelha, florzinhas delicadas, mangas de babado e lacinhos na cintura.'],
  ['vestidos', 'Macaquinho Babado', 'menina', 119.9, null, [C.vermelho, C.verde], ['2', '4', '6', '8', '10'], true, false,
    [img('macaquinho-dupla'), img('macaquinho-vermelho-1', 'Vermelho'), img('macaquinho-vermelho-2', 'Vermelho'), img('macaquinho-verde-1', 'Verde'), img('macaquinho-verde-2', 'Verde')],
    'Macaquinho com babado nos ombros e recorte transpassado na frente. Confortável e arrumado ao mesmo tempo.'],
  ['vestidos', 'Conjunto Colete e Short Morango', 'menina', 179.9, null, [C.amarelo], ['4', '6', '8', '10', '12'], true, true,
    [img('colete-amarelo-1'), img('colete-amarelo-2'), img('colete-amarelo-3')],
    'Conjunto de colete com botões e short, com bordados de morango e florzinhas. A bolsinha é vendida separadamente.'],
  ['vestidos', 'Vestido Floral Infantil', 'menina', 129.9, null, [C.rosa, C.lilas], ROUPA, false, false, [], 'Vestido leve com estampa floral, saia rodada e laço nas costas.'],
  ['vestidos', 'Vestido Princesa', 'menina', 189.9, 169.9, [C.rosa, C.branco], ['2', '4', '6', '8', '10', '12'], false, false, [], 'Corpo em cetim e saia de tule em camadas. Ideal para aniversários e festas.'],
  ['calcados-meninas', 'Sapatilha Laço Branca', 'menina', 89.9, null, [C.branco, C.rosa], range(18, 26), true, false, [], 'Sapatilha com laço delicado, fecho em velcro e palmilha macia.'],
  ['calcados-meninas', 'Sandália Infantil Feminina', 'menina', 69.9, 59.9, [C.dourado, C.lilas], range(20, 30), false, false, [], 'Sandália com tiras macias e fecho regulável.'],
  ['calcados-meninas', 'Tênis Infantil Feminino', 'menina', 119.9, null, [C.rosa, C.branco], range(24, 33), false, false, [], 'Tênis leve com cadarço elástico e sola flexível.'],
  ['calcados-meninos', 'Tênis Infantil Masculino', 'menino', 129.9, null, [C.azul, C.cinza], range(22, 33), true, false, [], 'Tênis com amortecimento, fecho em velcro e detalhes refletivos.'],
  ['calcados-meninos', 'Sandália Infantil Masculina', 'menino', 64.9, null, [C.marinho, C.menta], range(18, 28), false, false, [], 'Papete com tiras ajustáveis e solado leve.'],
  ['calcados-meninos', 'Sapatinho Infantil', 'menino', 59.9, 49.9, [C.bege, C.azul], range(18, 22), false, false, [], 'Sapatinho macio para os primeiros passos.'],
  ['acessorios', 'Bolsinha Pérolas Baby', 'menina', 79.9, null, [C.perola], ['U'], true, false, [img('colete-amarelo-3')], 'Bolsinha com alça de pérolas e corrente e aplicações de ursinhos e laço.'],
  ['acessorios', 'Laço Infantil', 'menina', 24.9, null, [C.vermelho, C.amarelo, C.verde], ['U'], false, true, [], 'Laço grande em tecido, preso em presilha ou faixa.'],
  ['acessorios', 'Tiara Delicada', 'menina', 34.9, null, [C.rosa, C.dourado], ['U'], false, false, [], 'Tiara forrada e confortável, que não aperta.'],
  ['moda-praia', 'Maiô Infantil', 'menina', 89.9, null, [C.menta, C.lilas], ['2', '4', '6', '8', '10', '12'], true, false, [], 'Maiô com babado nos ombros e tecido com proteção UV.'],
  ['moda-praia', 'Biquíni Infantil', 'menina', 69.9, 54.9, [C.amarelo, C.rosa], ['2', '4', '6', '8', '10'], false, false, [], 'Biquíni estampado com alças cruzadas.'],
  ['moda-praia', 'Sunga Infantil', 'menino', 49.9, null, [C.azul, C.marinho], ['2', '4', '6', '8', '10', '12'], false, false, [], 'Sunga boxer com proteção UV.'],
  ['moda-praia', 'Conjunto Praia', 'menino', 99.9, null, [C.menta, C.azul], ['2', '4', '6', '8', '10'], false, false, [], 'Camiseta com proteção UV e bermuda de secagem rápida.'],
];
const CUSTOMERS = [
  ['Ana Clara Souza', '00900000001', { cep: '64800-000', state: 'PI', city: 'Floriano', district: 'Centro', street: 'Rua Exemplo', number: '120', complement: '' }],
  ['Mariana Lima', '00900000002', { cep: '64000-000', state: 'PI', city: 'Teresina', district: 'Jóquei', street: 'Avenida Fictícia', number: '45', complement: 'Apto 2' }],
  ['Joana Ribeiro', '00900000003', { cep: '60000-000', state: 'CE', city: 'Fortaleza', district: 'Aldeota', street: 'Rua Modelo', number: '300', complement: '' }],
  ['Paula Mendes', '00900000004', null],
  ['Luciana Alves', '00900000005', { cep: '01000-000', state: 'SP', city: 'São Paulo', district: 'Sé', street: 'Rua Demonstração', number: '10', complement: '' }],
  ['Fernanda Costa', '00900000006', null],
  ['Beatriz Nunes', '00900000007', { cep: '64800-000', state: 'PI', city: 'Floriano', district: 'Irapuá', street: 'Rua Teste', number: '8', complement: '' }],
];
const BANNERS = [
  ['Diva Baby – Moda Infantil', 'Vestidos, calçados, acessórios e moda praia para os pequenos.', 'Ver novidades', '/loja?tag=novidades', '/images/produtos/colete-amarelo-1.webp', '#FBE3E4'],
  ['Peças com bordado e laço', 'Delicadeza em cada detalhe — escolha o tamanho e a cor.', 'Ver vestidos', '/categoria/vestidos', '/images/produtos/poa-vermelho-1.webp', '#E2F2EC'],
  ['Enviamos para todo o Brasil', 'Ou retire sem custo na loja, em Floriano-PI.', 'Como funciona', '/entregas', null, '#F1E8F7'],
];

function rng(seedN) {
  let a = seedN;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const daysAgo = (d, h = 0) => new Date(Date.now() - d * 864e5 - h * 3600e3).toISOString();

/** Pedidos de exemplo passam pelas mesmas regras de estoque (importado tarde para evitar ciclo) */
let changeStatusFn = null;
export const registerChangeStatus = (fn) => { changeStatusFn = fn; };

function seed() {
  const rand = rng(2026);
  const cents = (v) => Math.round(v * 100);
  db.settings = structuredClone(DEFAULT_SETTINGS);
  const admin = insert('users', { name: 'Usuária Demonstração', email: 'demo@divababy.local', role: 'admin', active: true, created_at: now() });

  const catId = {};
  CATEGORIES.forEach(([slug, name, kind, color, description, image], i) => {
    catId[slug] = insert('categories', { slug, name, kind, color, description, image_url: image, sort: i }).id;
  });

  const variants = [];
  PRODUCTS.forEach(([cat, name, gender, price, promo, colors, sizes, featured, best, images, desc], i) => {
    const stock = [];
    for (const c of colors) for (const s of sizes) {
      const r = rand();
      stock.push({ size: s, color: c.name, quantity: r < 0.14 ? 0 : r < 0.3 ? 1 + Math.floor(rand() * 2) : 4 + Math.floor(rand() * 9) });
    }
    const pid = saveProductRows(null, {
      name, description: desc, categoryId: catId[cat], gender, priceCents: cents(price), promoPriceCents: promo ? cents(promo) : null,
      sizes, colors, images: images.map((im) => ({ ...im, alt: name })), stock, isActive: true, isFeatured: featured, isBestseller: best,
    }, admin);
    const p = db.products.find((x) => x.id === pid);
    p.is_sample = true;
    p.created_at = daysAgo(featured ? 2 + i : 30 + i);
    db.product_variants.filter((v) => v.product_id === pid).forEach((v) => variants.push({ v, name, price: cents(promo ?? price), left: v.quantity }));
  });

  const custs = CUSTOMERS.map(([name, phone, address]) => insert('customers', { name, phone, address, consent_at: daysAgo(40), anonymized_at: null, created_at: daysAgo(40) }));

  const plan = ['entregue', 'entregue', 'enviado', 'entregue', 'cancelado', 'separando', 'entregue', 'confirmado',
    'enviado', 'entregue', 'separando', 'confirmado', 'novo', 'novo', 'novo'];
  const paths = { confirmado: ['confirmado'], separando: ['confirmado', 'separando'], enviado: ['confirmado', 'separando', 'enviado'],
    entregue: ['confirmado', 'separando', 'enviado', 'entregue'], cancelado: ['confirmado', 'cancelado'], novo: [] };
  plan.forEach((status, i) => {
    const c = custs[i % custs.length];
    const created = daysAgo(i >= 12 ? 0 : Math.max(1, 24 - i * 2), (i % 6) + 1);
    const picks = [];
    const n = 1 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const pool = variants.filter((x) => x.left >= 2 && !picks.includes(x));
      const pick = pool[Math.floor(rand() * pool.length)];
      if (pick) { picks.push(pick); pick.left -= 1; }
    }
    const subtotal = picks.reduce((s, x) => s + x.price, 0);
    const envio = !!c.address && c.address.city !== 'Floriano';
    db.orderNumber += 1;
    const o = insert('orders', {
      number: db.orderNumber, customer_id: c.id, status: 'novo', delivery_method: envio ? 'envio' : 'retirada',
      shipping_cents: envio ? null : 0, shipping_label: envio ? 'Frete a combinar pelo WhatsApp' : 'Retirada na loja',
      payment_method: ['pix', 'cartao', 'combinar'][i % 3], payment_status: 'pendente', payment_ref: null,
      subtotal_cents: subtotal, total_cents: subtotal,
      customer_snapshot: { name: c.name, phone: c.phone, address: envio ? c.address : null }, notes: null,
      stock_deducted_at: null, stock_restored_at: null, created_at: created, updated_at: created,
    });
    for (const x of picks) {
      insert('order_items', { order_id: o.id, product_id: x.v.product_id, variant_id: x.v.id, product_name: x.name,
        size: x.v.size, color: x.v.color, quantity: 1, unit_price_cents: x.price });
    }
    insert('order_status_history', { order_id: o.id, status: 'novo', note: 'Pedido feito pela loja virtual', user_id: null, created_at: created });
    paths[status].forEach((st, k) => {
      changeStatusFn(o.id, st, admin, undefined, new Date(new Date(created).getTime() + (k + 1) * 3 * 3600e3).toISOString());
    });
  });

  BANNERS.forEach(([title, subtitle, ctaLabel, ctaLink, imageUrl, background], i) =>
    insert('banners', { title, subtitle, cta_label: ctaLabel, cta_link: ctaLink, image_url: imageUrl, background, active: true, sort: i }));
}

export { DEDUCTED_STATUSES };
