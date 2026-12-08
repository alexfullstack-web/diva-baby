// Dados de EXEMPLO para a demonstração (produtos, preços, clientes e pedidos fictícios).
// Rodar manualmente:  npm run seed   (apaga tudo e recria)
import './env.js';
import { pathToFileURL } from 'node:url';
import { query, tx, ensureSchema } from './db.js';
import { hashPassword } from './lib/auth.js';
import { slugify } from './lib/products.js';

const C = {
  rosa: { name: 'Rosa', hex: '#f6b3c8' },
  lilas: { name: 'Lilás', hex: '#cdb8e8' },
  branco: { name: 'Branco', hex: '#fbfaf7' },
  amarelo: { name: 'Amarelo', hex: '#ffe08a' },
  azul: { name: 'Azul', hex: '#9fd0ee' },
  marinho: { name: 'Azul-marinho', hex: '#3d4f7c' },
  verde: { name: 'Verde-água', hex: '#a6dfd3' },
  vermelho: { name: 'Vermelho', hex: '#ee7b7b' },
  dourado: { name: 'Dourado', hex: '#e3c47a' },
  bege: { name: 'Bege', hex: '#e9d8c4' },
  cinza: { name: 'Cinza', hex: '#c4c8cf' },
  preto: { name: 'Preto', hex: '#45464d' },
};
const ROUPA = ['1', '2', '4', '6', '8', '10', '12'];
const BEBE = ['1', '2', '4', '6'];

const CATEGORIES = [
  { slug: 'vestidos', name: 'Vestidos', kind: 'roupa', emoji: '👗', color: '#ffd6e0' },
  { slug: 'calcados-meninas', name: 'Calçados meninas', kind: 'calcado', emoji: '🩰', color: '#f3e1ff' },
  { slug: 'calcados-meninos', name: 'Calçados meninos', kind: 'calcado', emoji: '👟', color: '#d6ecff' },
  { slug: 'acessorios', name: 'Acessórios', kind: 'acessorio', emoji: '🎀', color: '#fff1c9' },
  { slug: 'moda-praia', name: 'Moda praia', kind: 'roupa', emoji: '🩱', color: '#d4f0f0' },
];

// [categoria, nome, gênero, preço, promo, cores, tamanhos, novidade, descrição]
const PRODUCTS = [
  ['vestidos', 'Vestido Floral Jardim', 'menina', 129.9, null, [C.rosa, C.amarelo], ROUPA, true,
    'Vestido em viscose macia com estampa floral delicada, saia rodada e laço nas costas. Fresquinho para o calor do Piauí.'],
  ['vestidos', 'Vestido Tule Princesa', 'menina', 189.9, 159.9, [C.rosa, C.lilas, C.branco], ROUPA, true,
    'Corpo em cetim com saia de tule em camadas e forro de algodão. Perfeito para aniversários e festas.'],
  ['vestidos', 'Vestido Xadrez Vichy', 'menina', 99.9, null, [C.vermelho, C.azul], ROUPA, false,
    'Clássico xadrez vichy em tricoline 100% algodão, com babado na barra e botões de madeira.'],
  ['vestidos', 'Vestido Bata Bordado', 'menina', 119.9, 94.9, [C.branco, C.verde], BEBE, false,
    'Batinha com bordado inglês na pala, ideal para bebês e primeiros passos. Acompanha calcinha.'],
  ['calcados-meninas', 'Sapatilha Laço Glitter', 'menina', 79.9, null, [C.rosa, C.dourado], ['18', '19', '20', '21', '22', '23', '24', '25', '26'], true,
    'Sapatilha com laço em glitter, palmilha acolchoada e solado antiderrapante.'],
  ['calcados-meninas', 'Sandália Flor', 'menina', 69.9, 59.9, [C.branco, C.lilas], ['20', '21', '22', '23', '24', '25', '26', '27', '28'], false,
    'Sandália com aplicação de flor e fecho em velcro — a criança calça sozinha.'],
  ['calcados-meninas', 'Tênis Casual Rosa', 'menina', 119.9, null, [C.rosa, C.branco], ['24', '25', '26', '27', '28', '29', '30', '31', '32', '33'], false,
    'Tênis leve em lona com cadarço elástico e sola flexível.'],
  ['calcados-meninos', 'Tênis Aventura', 'menino', 129.9, null, [C.azul, C.cinza], ['22', '23', '24', '25', '26', '27', '28', '29', '30', '31', '32', '33'], true,
    'Tênis esportivo com amortecimento, fecho em velcro e detalhes refletivos.'],
  ['calcados-meninos', 'Sandália Papete', 'menino', 64.9, null, [C.marinho, C.verde], ['20', '21', '22', '23', '24', '25', '26', '27', '28'], false,
    'Papete com tiras ajustáveis e solado de EVA, leve e confortável.'],
  ['calcados-meninos', 'Mocassim Kids', 'menino', 89.9, 74.9, [C.bege, C.marinho], ['18', '19', '20', '21', '22', '23', '24', '25'], false,
    'Mocassim em material sintético macio, para ocasiões especiais.'],
  ['acessorios', 'Tiara Laço Cetim', 'menina', 29.9, null, [C.rosa, C.branco, C.vermelho], ['U'], true,
    'Tiara forrada com laço de cetim, não aperta a cabecinha.'],
  ['acessorios', 'Kit Presilhas Arco-íris', 'menina', 24.9, null, [C.lilas], ['U'], false,
    'Kit com 6 presilhas coloridas com aplicações de arco-íris e estrelas.'],
  ['acessorios', 'Bolsinha Coração', 'menina', 49.9, 39.9, [C.rosa, C.dourado], ['U'], false,
    'Bolsinha transversal em formato de coração com alça regulável.'],
  ['acessorios', 'Boné Kids Dino', 'menino', 39.9, null, [C.verde, C.azul], ['U'], true,
    'Boné com aba curva e bordado de dinossauro, regulagem traseira.'],
  ['moda-praia', 'Maiô Babado Sereia', 'menina', 89.9, null, [C.verde, C.lilas], ['2', '4', '6', '8', '10', '12'], true,
    'Maiô com babado nos ombros, tecido com proteção UV FPS 50+.'],
  ['moda-praia', 'Biquíni Frutinhas', 'menina', 69.9, 54.9, [C.amarelo, C.rosa], ['2', '4', '6', '8', '10'], false,
    'Biquíni estampado com frutinhas, top com alças cruzadas.'],
  ['moda-praia', 'Sunga Tubarão', 'menino', 49.9, null, [C.azul, C.marinho], ['2', '4', '6', '8', '10', '12'], false,
    'Sunga boxer com estampa de tubarões, proteção UV FPS 50+.'],
  ['moda-praia', 'Bermuda Praia Ondas', 'menino', 59.9, null, [C.verde, C.azul], ['2', '4', '6', '8', '10', '12'], true,
    'Bermuda tactel de secagem rápida com cordão e bolso traseiro.'],
];

const CUSTOMERS = [
  ['Ana Clara Souza', '00900000001', { cep: '64800-000', street: 'Rua Exemplo', number: '120', district: 'Centro', city: 'Floriano', state: 'PI' }],
  ['Mariana Lima', '00900000002', { cep: '64000-000', street: 'Av. Fictícia', number: '45', district: 'Jóquei', city: 'Teresina', state: 'PI' }],
  ['Joana Ribeiro', '00900000003', { cep: '60000-000', street: 'Rua Modelo', number: '300', district: 'Aldeota', city: 'Fortaleza', state: 'CE' }],
  ['Paula Mendes', '00900000004', null],
  ['Luciana Alves', '00900000005', { cep: '01000-000', street: 'Rua Demonstração', number: '10', district: 'Sé', city: 'São Paulo', state: 'SP' }],
  ['Fernanda Costa', '00900000006', null],
];

function rng(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TABLES = ['order_items', 'orders', 'customers', 'stock', 'products', 'categories', 'admin_users', 'settings'];

export async function seed({ reset = false } = {}) {
  if (reset) {
    for (const t of TABLES) await query(`DROP TABLE IF EXISTS ${t} CASCADE`);
    await ensureSchema();
  }
  const rand = rng(2026);
  const cents = (v) => Math.round(v * 100);

  await tx(async (db) => {
    const demoEmail = process.env.DEMO_ADMIN_EMAIL || 'demo@divababy.local';
    const demoPass = process.env.DEMO_ADMIN_PASSWORD || 'Demo@2026';
    await db.query(
      `INSERT INTO admin_users (email, name, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING`,
      [demoEmail, 'Usuária de demonstração', await hashPassword(demoPass)]
    );

    const catId = {};
    for (const [i, c] of CATEGORIES.entries()) {
      const { rows } = await db.query(
        `INSERT INTO categories (slug, name, sort, kind, emoji, color) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [c.slug, c.name, i, c.kind, c.emoji, c.color]
      );
      catId[c.slug] = rows[0].id;
    }

    const products = [];
    for (const [i, [cat, name, gender, price, promo, colors, sizes, isNew, desc]] of PRODUCTS.entries()) {
      const created = new Date(Date.now() - (isNew ? 3 + i : 40 + i * 3) * 864e5);
      const { rows } = await db.query(
        `INSERT INTO products (slug, name, description, category_id, gender, price_cents, promo_price_cents,
           images, colors, sizes, is_active, is_new, is_sample, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'[]',$8,$9,TRUE,$10,TRUE,$11) RETURNING id`,
        [slugify(name), name, desc, catId[cat], gender, cents(price), promo ? cents(promo) : null,
          JSON.stringify(colors), JSON.stringify(sizes), isNew, created.toISOString()]
      );
      const id = rows[0].id;
      const stock = [];
      for (const color of colors) {
        for (const size of sizes) {
          const r = rand();
          // ~15% esgotado, ~15% estoque baixo, resto entre 3 e 12
          const qty = r < 0.15 ? 0 : r < 0.3 ? 1 + Math.floor(rand() * 2) : 3 + Math.floor(rand() * 10);
          stock.push({ size, color: color.name, qty });
          await db.query('INSERT INTO stock (product_id, size, color, qty) VALUES ($1,$2,$3,$4)', [id, size, color.name, qty]);
        }
      }
      products.push({ id, name, price: cents(promo ?? price), stock });
    }

    // Clientes e pedidos de exemplo (últimos 25 dias)
    const custIds = [];
    for (const [name, phone, address] of CUSTOMERS) {
      const { rows } = await db.query(
        `INSERT INTO customers (name, phone, address, consent_at, created_at) VALUES ($1,$2,$3, now(), now() - interval '30 days') RETURNING id`,
        [name, phone, address ? JSON.stringify(address) : null]
      );
      custIds.push({ id: rows[0].id, name, phone, address });
    }

    const statuses = ['entregue', 'entregue', 'enviado', 'entregue', 'separando', 'confirmado', 'entregue',
      'cancelado', 'enviado', 'entregue', 'confirmado', 'novo', 'novo', 'entregue'];
    const ded = ['confirmado', 'separando', 'enviado', 'entregue'];
    for (const [i, status] of statuses.entries()) {
      const cust = custIds[i % custIds.length];
      const daysAgo = i >= 11 ? 0 : Math.max(0, 24 - i * 2 - Math.floor(rand() * 2));
      const created = new Date(Date.now() - daysAgo * 864e5 - Math.floor(rand() * 5) * 3600e3);
      const nItems = 1 + Math.floor(rand() * 3);
      const items = [];
      for (let k = 0; k < nItems; k++) {
        const p = products[Math.floor(rand() * products.length)];
        const options = p.stock.filter((s) => s.qty >= 2);
        if (!options.length) continue;
        const s = options[Math.floor(rand() * options.length)];
        if (items.some((it) => it.p.id === p.id && it.s === s)) continue;
        items.push({ p, s, qty: 1 });
      }
      if (!items.length) continue;
      const subtotal = items.reduce((t, it) => t + it.p.price * it.qty, 0);
      const envio = !!cust.address && cust.address.city !== 'Floriano';
      const shipping = envio ? (cust.address.state === 'PI' ? 1800 : cust.address.state === 'CE' ? 2800 : 3800) : 0;
      const deducted = ded.includes(status);
      const snapshot = { name: cust.name, phone: cust.phone, email: null, address: envio ? cust.address : null };
      const { rows } = await db.query(
        `INSERT INTO orders (code, customer_id, status, delivery_method, shipping_cents, shipping_label, payment_method,
           subtotal_cents, total_cents, customer_snapshot, stock_deducted, history, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13) RETURNING id`,
        [`DB${String(i + 1).padStart(5, '0')}`, cust.id, status, envio ? 'envio' : 'retirada', shipping,
          envio ? 'Envio — tabela por região' : 'Retirada na loja', ['pix', 'cartao', 'combinar'][i % 3],
          subtotal, subtotal + shipping, JSON.stringify(snapshot), deducted,
          JSON.stringify([{ status: 'novo', at: created.toISOString(), by: 'cliente' }, ...(status !== 'novo' ? [{ status, at: created.toISOString(), by: 'Exemplo' }] : [])]),
          created.toISOString()]
      );
      for (const it of items) {
        await db.query(
          `INSERT INTO order_items (order_id, product_id, product_name, size, color, qty, unit_price_cents) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [rows[0].id, it.p.id, it.p.name, it.s.size, it.s.color, it.qty, it.p.price]
        );
        if (deducted) {
          it.s.qty -= it.qty;
          await db.query('UPDATE stock SET qty = qty - $4 WHERE product_id=$1 AND size=$2 AND color=$3', [it.p.id, it.s.size, it.s.color, it.qty]);
        }
      }
    }
    // mantém a sequência de pedidos depois dos códigos de exemplo
    await db.query(`SELECT setval(pg_get_serial_sequence('orders','id'), (SELECT MAX(id) FROM orders))`);
  });
  console.log(`✓ Dados de exemplo criados: ${PRODUCTS.length} produtos, ${CUSTOMERS.length} clientes, pedidos de exemplo.`);
}

// Execução direta: node server/seed.js --reset
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await ensureSchema();
  await seed({ reset: process.argv.includes('--reset') });
  process.exit(0);
}
