// DADOS DE DEMONSTRAÇÃO — produtos, preços, estoques, clientes e pedidos FICTÍCIOS.
// Uso: npm run db:seed   (apaga tudo e recria)
import '../env.js';
import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { query, getDb, closeDb } from './client.js';
import { migrate } from './migrate.js';
import { saveProduct } from '../modules/products/products.service.js';
import { changeStatus } from '../modules/orders/orders.service.js';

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
  ['vestidos', 'Vestido Floral Infantil', 'menina', 129.9, null, [C.rosa, C.lilas], ROUPA, false, false, [],
    'Vestido leve com estampa floral, saia rodada e laço nas costas.'],
  ['vestidos', 'Vestido Princesa', 'menina', 189.9, 169.9, [C.rosa, C.branco], ['2', '4', '6', '8', '10', '12'], false, false, [],
    'Corpo em cetim e saia de tule em camadas. Ideal para aniversários e festas.'],
  ['calcados-meninas', 'Sapatilha Laço Branca', 'menina', 89.9, null, [C.branco, C.rosa], range(18, 26), true, false, [],
    'Sapatilha com laço delicado, fecho em velcro e palmilha macia.'],
  ['calcados-meninas', 'Sandália Infantil Feminina', 'menina', 69.9, 59.9, [C.dourado, C.lilas], range(20, 30), false, false, [],
    'Sandália com tiras macias e fecho regulável.'],
  ['calcados-meninas', 'Tênis Infantil Feminino', 'menina', 119.9, null, [C.rosa, C.branco], range(24, 33), false, false, [],
    'Tênis leve com cadarço elástico e sola flexível.'],
  ['calcados-meninos', 'Tênis Infantil Masculino', 'menino', 129.9, null, [C.azul, C.cinza], range(22, 33), true, false, [],
    'Tênis com amortecimento, fecho em velcro e detalhes refletivos.'],
  ['calcados-meninos', 'Sandália Infantil Masculina', 'menino', 64.9, null, [C.marinho, C.menta], range(18, 28), false, false, [],
    'Papete com tiras ajustáveis e solado leve.'],
  ['calcados-meninos', 'Sapatinho Infantil', 'menino', 59.9, 49.9, [C.bege, C.azul], range(18, 22), false, false, [],
    'Sapatinho macio para os primeiros passos.'],
  ['acessorios', 'Bolsinha Pérolas Baby', 'menina', 79.9, null, [C.perola], ['U'], true, false,
    [img('colete-amarelo-3')], 'Bolsinha com alça de pérolas e corrente e aplicações de ursinhos e laço.'],
  ['acessorios', 'Laço Infantil', 'menina', 24.9, null, [C.vermelho, C.amarelo, C.verde], ['U'], false, true, [],
    'Laço grande em tecido, preso em presilha ou faixa.'],
  ['acessorios', 'Tiara Delicada', 'menina', 34.9, null, [C.rosa, C.dourado], ['U'], false, false, [],
    'Tiara forrada e confortável, que não aperta.'],
  ['moda-praia', 'Maiô Infantil', 'menina', 89.9, null, [C.menta, C.lilas], ['2', '4', '6', '8', '10', '12'], true, false, [],
    'Maiô com babado nos ombros e tecido com proteção UV.'],
  ['moda-praia', 'Biquíni Infantil', 'menina', 69.9, 54.9, [C.amarelo, C.rosa], ['2', '4', '6', '8', '10'], false, false, [],
    'Biquíni estampado com alças cruzadas.'],
  ['moda-praia', 'Sunga Infantil', 'menino', 49.9, null, [C.azul, C.marinho], ['2', '4', '6', '8', '10', '12'], false, false, [],
    'Sunga boxer com proteção UV.'],
  ['moda-praia', 'Conjunto Praia', 'menino', 99.9, null, [C.menta, C.azul], ['2', '4', '6', '8', '10'], false, false, [],
    'Camiseta com proteção UV e bermuda de secagem rápida.'],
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

const TABLES = ['audit_logs', 'banners', 'store_settings', 'inventory_movements', 'order_status_history', 'order_items',
  'orders', 'customers', 'inventory', 'product_variants', 'product_images', 'products', 'categories', 'password_resets', 'users', 'schema_migrations'];

function rng(seed) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export async function seed({ reset = false, log = console.log } = {}) {
  if (reset) {
    for (const t of TABLES) await query(`DROP TABLE IF EXISTS ${t} CASCADE`);
    await query('DROP SEQUENCE IF EXISTS order_number_seq');
    await migrate({ log: () => {} });
  }
  const rand = rng(2026);
  const cents = (v) => Math.round(v * 100);

  const { rows: [admin] } = await query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,'admin') RETURNING id, name`,
    ['Usuária Demonstração', process.env.DEMO_ADMIN_EMAIL || 'demo@divababy.local',
      await bcrypt.hash(process.env.DEMO_ADMIN_PASSWORD || 'Demo@2026', 12)]);

  const catId = {};
  for (const [i, [slug, name, kind, color, description, image]] of CATEGORIES.entries()) {
    const { rows } = await query(
      'INSERT INTO categories (slug, name, kind, color, description, image_url, sort) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id',
      [slug, name, kind, color, description, image, i]);
    catId[slug] = rows[0].id;
  }

  const variants = [];
  for (const [i, [cat, name, gender, price, promo, colors, sizes, featured, best, images, desc]] of PRODUCTS.entries()) {
    const stock = [];
    for (const c of colors) for (const s of sizes) {
      const r = rand();
      stock.push({ size: s, color: c.name, quantity: r < 0.14 ? 0 : r < 0.3 ? 1 + Math.floor(rand() * 2) : 4 + Math.floor(rand() * 9) });
    }
    const pid = await saveProduct(null, {
      name, description: desc, categoryId: catId[cat], gender, priceCents: cents(price), promoPriceCents: promo ? cents(promo) : null,
      sizes, colors, images: images.map((im) => ({ ...im, alt: name })), stock, isActive: true, isFeatured: featured, isBestseller: best,
    }, admin);
    await query(`UPDATE products SET is_sample = TRUE, created_at = now() - ($2 || ' days')::interval WHERE id = $1`, [pid, String(featured ? 2 + i : 30 + i)]);
    const { rows } = await query(
      `SELECT v.id, v.size, v.color, i.quantity FROM product_variants v JOIN inventory i ON i.variant_id = v.id WHERE v.product_id = $1`, [pid]);
    variants.push(...rows.map((v) => ({ ...v, name, price: cents(promo ?? price) })));
  }

  const custIds = [];
  for (const [name, phone, address] of CUSTOMERS) {
    const { rows } = await query(
      `INSERT INTO customers (name, phone, address, consent_at, created_at) VALUES ($1,$2,$3, now() - interval '40 days', now() - interval '40 days') RETURNING id`,
      [name, phone, address ? JSON.stringify(address) : null]);
    custIds.push({ id: rows[0].id, name, phone, address });
  }

  // Pedidos de exemplo dos últimos 25 dias, com status variados (as baixas de estoque seguem as regras reais)
  const plan = ['entregue', 'entregue', 'enviado', 'entregue', 'cancelado', 'separando', 'entregue', 'confirmado',
    'enviado', 'entregue', 'separando', 'confirmado', 'novo', 'novo', 'novo'];
  const db = await getDb();
  for (const [i, status] of plan.entries()) {
    const c = custIds[i % custIds.length];
    const daysAgo = i >= 12 ? 0 : Math.max(1, 24 - i * 2);
    const picks = [];
    const n = 1 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const pool = variants.filter((v) => v.quantity >= 2 && !picks.some((p) => p.id === v.id));
      const v = pool[Math.floor(rand() * pool.length)];
      if (v) { picks.push(v); v.quantity -= 1; }
    }
    const subtotal = picks.reduce((s, v) => s + v.price, 0);
    const envio = !!c.address && c.address.city !== 'Floriano';
    const { rows: [{ num }] } = await db.query("SELECT nextval('order_number_seq')::int AS num");
    const { rows: [o] } = await query(
      `INSERT INTO orders (number, customer_id, delivery_method, shipping_cents, shipping_label, payment_method,
         subtotal_cents, total_cents, customer_snapshot, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$7,$8, now() - ($9 || ' days')::interval - ($10 || ' hours')::interval, now()) RETURNING id`,
      [num, c.id, envio ? 'envio' : 'retirada', envio ? null : 0, envio ? 'Frete a combinar pelo WhatsApp' : 'Retirada na loja',
        ['pix', 'cartao', 'combinar'][i % 3], subtotal,
        JSON.stringify({ name: c.name, phone: c.phone, address: envio ? c.address : null }), String(daysAgo), String(i % 6 + 1)]);
    for (const v of picks) {
      await query(`INSERT INTO order_items (order_id, product_id, variant_id, product_name, size, color, quantity, unit_price_cents)
        VALUES ($1,(SELECT product_id FROM product_variants WHERE id = $2),$2,$3,$4,$5,1,$6)`, [o.id, v.id, v.name, v.size, v.color, v.price]);
    }
    await query("INSERT INTO order_status_history (order_id, status, note, created_at) SELECT id, 'novo', 'Pedido feito pela loja virtual', created_at FROM orders WHERE id = $1", [o.id]);
    const path = { confirmado: ['confirmado'], separando: ['confirmado', 'separando'], enviado: ['confirmado', 'separando', 'enviado'],
      entregue: ['confirmado', 'separando', 'enviado', 'entregue'], cancelado: ['confirmado', 'cancelado'], novo: [] }[status];
    for (const st of path) await changeStatus(o.id, st, admin);
    // datas dos eventos acompanham a data do pedido (dados de exemplo)
    await query(`UPDATE order_status_history SET created_at = (SELECT created_at FROM orders WHERE id = $1) + (id % 50) * interval '3 hours' WHERE order_id = $1 AND status <> 'novo'`, [o.id]);
    await query(`UPDATE inventory_movements SET created_at = (SELECT created_at FROM orders WHERE id = $1) + interval '2 hours' WHERE order_id = $1`, [o.id]);
  }

  const BANNERS = [
    ['Diva Baby – Moda Infantil', 'Vestidos, calçados, acessórios e moda praia para os pequenos.', 'Ver novidades', '/loja?tag=novidades', '/images/produtos/colete-amarelo-1.webp', '#FBE3E4'],
    ['Peças com bordado e laço', 'Delicadeza em cada detalhe — escolha o tamanho e a cor.', 'Ver vestidos', '/categoria/vestidos', '/images/produtos/poa-vermelho-1.webp', '#E2F2EC'],
    ['Enviamos para todo o Brasil', 'Ou retire sem custo na loja, em Floriano-PI.', 'Como funciona', '/entregas', null, '#F1E8F7'],
  ];
  for (const [i, b] of BANNERS.entries()) {
    await query('INSERT INTO banners (title, subtitle, cta_label, cta_link, image_url, background, sort) VALUES ($1,$2,$3,$4,$5,$6,$7)', [...b, i]);
  }
  await query('DELETE FROM audit_logs');
  log(`✓ Demonstração criada: ${PRODUCTS.length} produtos, ${CUSTOMERS.length} clientes, ${plan.length} pedidos, ${BANNERS.length} banners.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await migrate({ log: () => {} });
  await seed({ reset: process.argv.includes('--reset') });
  await closeDb(); // fecha direito (evita saltos na numeração dos pedidos)
  process.exit(0);
}
