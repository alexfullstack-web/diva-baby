// Testes de API dos fluxos principais. Rodam num banco temporário (PGlite), sem tocar nos dados da demonstração.
// Uso: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'divababy-test-'));
process.env.PGLITE_DIR = dir;
process.env.UPLOAD_DIR = path.join(dir, 'uploads');
delete process.env.DATABASE_URL;

const { createApp, initDatabase } = await import('../server/app.js');
const { closeDb } = await import('../server/db/client.js');

let server; let base; let cookie = '';
async function call(method, url, body, { auth = true } = {}) {
  const res = await fetch(base + url, {
    method, headers: { 'content-type': 'application/json', ...(auth && cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.get('set-cookie');
  if (set && auth) cookie = set.split(';')[0];
  return { status: res.status, data: await res.json().catch(() => null) };
}
const variantOf = async (slug, pick = (v) => v.quantity >= 3) => {
  const { data } = await call('GET', `/api/products/${slug}`);
  return { product: data.product, variant: data.product.variants.find(pick) };
};
const adminQty = async (productId, variantId) =>
  (await call('GET', `/api/admin/products/${productId}`)).data.variants.find((v) => v.id === variantId).quantity;
const order = (variantId, quantity = 1, extra = {}) => call('POST', '/api/orders', {
  customer: { name: 'Cliente Teste', phone: '(00) 91234-0000' }, delivery: { method: 'retirada' }, payment: 'pix',
  items: [{ variantId, quantity }], consent: true, ...extra,
}, { auth: false });

before(async () => {
  await initDatabase();
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server?.close();
  await closeDb();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('painel é protegido: sem login → 401', async () => {
  assert.equal((await call('GET', '/api/admin/dashboard', null, { auth: false })).status, 401);
  assert.equal((await call('GET', '/api/admin/orders', null, { auth: false })).status, 401);
});

test('login: senha errada é rejeitada e a correta cria sessão', async () => {
  assert.equal((await call('POST', '/api/auth/login', { email: 'demo@divababy.local', password: 'errada' }, { auth: false })).status, 401);
  const ok = await call('POST', '/api/auth/login', { email: 'demo@divababy.local', password: 'Demo@2026' });
  assert.equal(ok.status, 200);
  assert.ok(cookie.startsWith('divababy_admin='));
  assert.equal((await call('GET', '/api/auth/me')).data.email, 'demo@divababy.local');
});

let createdId;
test('cadastro de produto com variações e estoque', async () => {
  const cats = (await call('GET', '/api/admin/categories')).data;
  const r = await call('POST', '/api/admin/products', {
    name: 'Vestido Teste Automatizado', description: 'Teste', categoryId: cats[0].id, gender: 'menina', priceCents: 9990, promoPriceCents: 7990,
    sizes: ['2', '4'], colors: [{ name: 'Rosa', hex: '#EFA8AC' }, { name: 'Menta', hex: '#AED7C7' }],
    stock: [{ size: '2', color: 'Rosa', quantity: 3 }, { size: '4', color: 'Rosa', quantity: 0 }, { size: '2', color: 'Menta', quantity: 1 }],
    images: [], isActive: true, isFeatured: false, isBestseller: false,
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  createdId = r.data.id;
  assert.equal(r.data.variants.length, 4); // 2 tamanhos × 2 cores
  assert.equal(r.data.stock, 4);
  assert.equal(r.data.discountPercent, 20);
});

test('validação: promoção maior que o preço é recusada', async () => {
  const cats = (await call('GET', '/api/admin/categories')).data;
  const r = await call('POST', '/api/admin/products', {
    name: 'Inválido', categoryId: cats[0].id, gender: 'menina', priceCents: 1000, promoPriceCents: 2000,
    sizes: ['2'], colors: [{ name: 'Rosa', hex: '#EFA8AC' }],
  });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /promocional/);
});

test('edição de produto: preço, nome e estoque (gera movimentação de ajuste)', async () => {
  const p = (await call('GET', `/api/admin/products/${createdId}`)).data;
  const r = await call('PUT', `/api/admin/products/${createdId}`, {
    name: 'Vestido Teste Editado', description: 'Editado', categoryId: p.categoryId, gender: 'menina', priceCents: 10990, promoPriceCents: null,
    sizes: ['2', '4'], colors: p.colors, images: [],
    stock: [{ size: '2', color: 'Rosa', quantity: 5 }, { size: '4', color: 'Rosa', quantity: 0 }, { size: '2', color: 'Menta', quantity: 1 }, { size: '4', color: 'Menta', quantity: 0 }],
    isActive: true, isFeatured: true, isBestseller: false,
  });
  assert.equal(r.status, 200);
  assert.equal(r.data.name, 'Vestido Teste Editado');
  assert.equal(r.data.finalPriceCents, 10990);
  assert.equal(r.data.slug, 'vestido-teste-editado');
  const movs = (await call('GET', '/api/admin/inventory/movements')).data;
  assert.ok(movs.some((m) => m.reason === 'ajuste' && m.product_name === 'Vestido Teste Editado' && m.delta === 2));
});

test('loja: variação esgotada aparece com quantidade 0 e não pode ser comprada', async () => {
  const { variant } = await variantOf('vestido-teste-editado', (v) => v.size === '4' && v.color === 'Rosa');
  assert.equal(variant.quantity, 0);
  const r = await order(variant.id, 1);
  assert.equal(r.status, 409);
  assert.match(r.data.error, /esgotou/);
});

test('carrinho: validação avisa quando a quantidade passa do estoque', async () => {
  const { variant } = await variantOf('vestido-teste-editado', (v) => v.size === '2' && v.color === 'Menta');
  const r = await call('POST', '/api/cart/validate', { items: [{ variantId: variant.id, quantity: 3 }] }, { auth: false });
  assert.equal(r.data.ok, false);
  assert.equal(r.data.problems[0].available, 1);
});

test('checkout: dados inválidos são recusados com mensagem clara', async () => {
  const r = await call('POST', '/api/orders', { customer: { name: 'A', phone: '1' }, items: [] }, { auth: false });
  assert.equal(r.status, 400);
  const sem = await call('POST', '/api/orders', {
    customer: { name: 'Maria Teste', phone: '(00) 91234-0000' }, delivery: { method: 'envio' }, payment: 'pix', items: [{ variantId: 1, quantity: 1 }], consent: true,
  }, { auth: false });
  assert.equal(sem.status, 400);
  assert.match(sem.data.error, /endereço/);
});

let orderId; let num; let v1; let pid;
test('checkout: gera número do pedido, salva e monta o link do WhatsApp', async () => {
  const { product, variant } = await variantOf('vestido-teste-editado', (v) => v.size === '2' && v.color === 'Rosa');
  v1 = variant.id; pid = product.id;
  const r = await order(v1, 2, {
    delivery: { method: 'envio', address: { cep: '64000-000', state: 'pi', city: 'Teresina', district: 'Centro', street: 'Rua Teste', number: '1' } },
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  num = r.data.number;
  assert.match(r.data.code, /^#\d{6}$/);
  assert.ok(r.data.whatsappUrl.startsWith('https://wa.me/5500000000000?text='));
  assert.match(r.data.message, /Pedido: #\d{6}/);
  assert.match(r.data.message, /Tamanho: 2/);
  assert.match(r.data.message, /Cor: Rosa/);
  assert.match(r.data.message, /Quantidade: 2/);
  assert.match(r.data.message, /Aguardo a confirmação/);
  const list = (await call('GET', '/api/admin/orders?status=novo')).data.orders;
  orderId = list.find((o) => o.number === num).id;
  assert.ok(orderId);
  // pedido novo NÃO baixa estoque
  assert.equal(await adminQty(pid, v1), 5);
});

test('números de pedido são únicos e sequenciais', async () => {
  const r = await order(v1, 1);
  assert.equal(r.data.number, num + 1);
});

test('confirmação baixa o estoque UMA única vez', async () => {
  const c = await call('PATCH', `/api/admin/orders/${orderId}/status`, { status: 'confirmado' });
  assert.equal(c.status, 200, JSON.stringify(c.data));
  assert.equal(await adminQty(pid, v1), 3);
  await call('PATCH', `/api/admin/orders/${orderId}/status`, { status: 'separando' });
  await call('PATCH', `/api/admin/orders/${orderId}/status`, { status: 'enviado' });
  await call('PATCH', `/api/admin/orders/${orderId}/status`, { status: 'confirmado' }); // volta: não pode baixar de novo
  assert.equal(await adminQty(pid, v1), 3);
  const back = await call('PATCH', `/api/admin/orders/${orderId}/status`, { status: 'novo' });
  assert.equal(back.status, 409);
});

test('cancelamento devolve o estoque UMA única vez e não pode ser reaberto', async () => {
  const c = await call('PATCH', `/api/admin/orders/${orderId}/status`, { status: 'cancelado' });
  assert.equal(c.status, 200);
  assert.equal(await adminQty(pid, v1), 5);
  const again = await call('PATCH', `/api/admin/orders/${orderId}/status`, { status: 'confirmado' });
  assert.equal(again.status, 409);
  assert.equal(await adminQty(pid, v1), 5);
  const movs = (await call('GET', `/api/admin/inventory/movements?variantId=${v1}`)).data.filter((m) => m.order_code === `#${String(num).padStart(6, '0')}`);
  assert.deepEqual(movs.map((m) => m.reason).sort(), ['cancelamento', 'venda']);
});

test('confirmação é bloqueada se faltar estoque', async () => {
  const { variant } = await variantOf('vestido-teste-editado', (v) => v.size === '2' && v.color === 'Menta');
  const a = await order(variant.id, 1);
  const b = await order(variant.id, 1);
  const list = (await call('GET', '/api/admin/orders?status=novo')).data.orders;
  const ida = list.find((o) => o.number === a.data.number).id;
  const idb = list.find((o) => o.number === b.data.number).id;
  assert.equal((await call('PATCH', `/api/admin/orders/${ida}/status`, { status: 'confirmado' })).status, 200);
  const r = await call('PATCH', `/api/admin/orders/${idb}/status`, { status: 'confirmado' });
  assert.equal(r.status, 409);
  assert.match(r.data.error, /Estoque insuficiente/);
});

test('ajuste manual de estoque registra movimentação', async () => {
  const r = await call('POST', '/api/admin/inventory/adjust', { variantId: v1, mode: 'entrada', quantity: 4, note: 'Chegada de mercadoria' });
  assert.equal(r.status, 200);
  assert.equal(r.data.quantity, 9);
  const neg = await call('POST', '/api/admin/inventory/adjust', { variantId: v1, mode: 'saida', quantity: 99, note: 'Teste' });
  assert.equal(neg.status, 400);
  const movs = (await call('GET', `/api/admin/inventory/movements?variantId=${v1}`)).data;
  assert.equal(movs[0].reason, 'entrada');
  assert.equal(movs[0].note, 'Chegada de mercadoria');
});

test('cliente consulta o pedido com número + telefone (e não com telefone errado)', async () => {
  const ok = await call('POST', '/api/orders/lookup', { number: String(num), phone: '00912340000' }, { auth: false });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.status, 'cancelado');
  const bad = await call('POST', '/api/orders/lookup', { number: String(num), phone: '00999999999' }, { auth: false });
  assert.equal(bad.status, 404);
});

test('LGPD: anonimizar cliente apaga dados pessoais e mantém o pedido', async () => {
  const cs = (await call('GET', '/api/admin/customers?q=Cliente Teste')).data;
  const id = cs[0].id;
  assert.equal((await call('POST', `/api/admin/customers/${id}/anonymize`)).status, 200);
  const c = (await call('GET', `/api/admin/customers/${id}`)).data;
  assert.equal(c.name, 'Cliente removida');
  assert.equal(c.address, null);
  assert.ok(c.orders.length > 0);
});

test('exclusão: produto com pedidos é arquivado; sem pedidos é apagado', async () => {
  const r = await call('DELETE', `/api/admin/products/${createdId}`);
  assert.equal(r.data.archived, true);
  assert.equal((await call('GET', '/api/products/vestido-teste-editado', null, { auth: false })).status, 404);
  const cats = (await call('GET', '/api/admin/categories')).data;
  const n = await call('POST', '/api/admin/products', { name: 'Para apagar', categoryId: cats[0].id, gender: 'menina', priceCents: 100, sizes: ['U'], colors: [{ name: 'Rosa', hex: '#EFA8AC' }] });
  assert.equal((await call('DELETE', `/api/admin/products/${n.data.id}`)).data.deleted, true);
});

test('auditoria registra operações administrativas', async () => {
  const logs = (await call('GET', '/api/admin/audit')).data;
  const actions = logs.map((l) => `${l.action}:${l.entity}`);
  for (const a of ['login:usuario', 'criar:produto', 'editar:produto', 'alterar status:pedido', 'ajustar estoque:variacao', 'anonimizar (LGPD):cliente']) {
    assert.ok(actions.includes(a), `faltou ${a}`);
  }
});

test('upload recusa arquivo que não é imagem', async () => {
  const fake = `data:image/png;base64,${Buffer.from('não sou imagem').toString('base64')}`;
  assert.equal((await call('POST', '/api/admin/uploads', { dataUrl: fake })).status, 400);
});

test('logout encerra a sessão', async () => {
  await call('POST', '/api/auth/logout');
  cookie = cookie.replace(/=.*/, '=');
  assert.equal((await call('GET', '/api/admin/dashboard')).status, 401);
});
