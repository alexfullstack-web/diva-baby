// Testes da API simulada (as mesmas regras que um backend real teria). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/mock/handlers.js';

async function call(method, url, body) {
  try {
    return await handle(method, `/api${url}`, body);
  } catch (e) {
    return { status: e.status || 500, data: { error: e.message, details: e.details } };
  }
}
const variantOf = async (slug, pick) => {
  const { data } = await call('GET', `/products/${slug}`);
  return { product: data.product, variant: data.product.variants.find(pick) };
};
const qty = async (pid, vid) => (await call('GET', `/admin/products/${pid}`)).data.variants.find((v) => v.id === vid).quantity;
const order = (variantId, quantity = 1, extra = {}) => call('POST', '/orders', {
  customer: { name: 'Cliente Teste', phone: '(00) 91234-0000' }, delivery: { method: 'retirada' }, payment: 'pix',
  items: [{ variantId, quantity }], consent: true, ...extra,
});

test('dados de demonstração: 19 produtos nas 5 categorias e 15 pedidos', async () => {
  const cats = (await call('GET', '/categories')).data;
  assert.equal(cats.length, 5);
  assert.equal(cats.reduce((s, c) => s + c.productCount, 0), 19);
  assert.equal((await call('GET', '/products', null)).data.length, 19);
});

test('painel é protegido: sem login → 401', async () => {
  assert.equal((await call('GET', '/admin/dashboard')).status, 401);
  assert.equal((await call('GET', '/admin/orders')).status, 401);
  assert.equal((await call('GET', '/auth/session')).data.user, null);
});

test('login: senha errada é recusada; a correta abre a sessão', async () => {
  assert.equal((await call('POST', '/auth/login', { email: 'demo@divababy.local', password: 'errada' })).status, 401);
  assert.equal((await call('POST', '/auth/login', { email: 'demo@divababy.local', password: 'Demo@2026' })).status, 200);
  assert.equal((await call('GET', '/auth/session')).data.user.email, 'demo@divababy.local');
});

let pid;
test('cadastro de produto com variações tamanho × cor', async () => {
  const cats = (await call('GET', '/admin/categories')).data;
  const r = await call('POST', '/admin/products', {
    name: 'Vestido Teste', description: 'Teste', categoryId: cats[0].id, gender: 'menina', priceCents: 9990, promoPriceCents: 7990,
    sizes: ['2', '4'], colors: [{ name: 'Rosa', hex: '#EFA8AC' }, { name: 'Menta', hex: '#AED7C7' }],
    stock: [{ size: '2', color: 'Rosa', quantity: 3 }, { size: '2', color: 'Menta', quantity: 1 }],
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  pid = r.data.id;
  assert.equal(r.data.variants.length, 4);
  assert.equal(r.data.stock, 4);
  assert.equal(r.data.discountPercent, 20);
});

test('validação: promoção maior que o preço é recusada', async () => {
  const r = await call('POST', '/admin/products', { name: 'Produto inválido', categoryId: 1, gender: 'menina', priceCents: 1000, promoPriceCents: 2000, sizes: ['2'], colors: [{ name: 'Rosa', hex: '#EFA8AC' }] });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /promocional/);
});

test('edição de produto altera preço, nome e estoque (com movimentação de ajuste)', async () => {
  const p = (await call('GET', `/admin/products/${pid}`)).data;
  const r = await call('PUT', `/admin/products/${pid}`, {
    name: 'Vestido Teste Editado', categoryId: p.categoryId, gender: 'menina', priceCents: 10990, promoPriceCents: null,
    sizes: ['2', '4'], colors: p.colors, stock: [{ size: '2', color: 'Rosa', quantity: 5 }, { size: '2', color: 'Menta', quantity: 1 }],
  });
  assert.equal(r.status, 200);
  assert.equal(r.data.slug, 'vestido-teste-editado');
  assert.equal(r.data.finalPriceCents, 10990);
  const movs = (await call('GET', '/admin/inventory/movements')).data;
  assert.ok(movs.some((m) => m.reason === 'ajuste' && m.delta === 2));
});

test('variação esgotada não pode ser comprada', async () => {
  const { variant } = await variantOf('vestido-teste-editado', (v) => v.size === '4' && v.color === 'Rosa');
  assert.equal(variant.quantity, 0);
  const r = await order(variant.id);
  assert.equal(r.status, 409);
  assert.match(r.data.error, /esgotou/);
});

test('carrinho avisa quando a quantidade passa do estoque', async () => {
  const { variant } = await variantOf('vestido-teste-editado', (v) => v.size === '2' && v.color === 'Menta');
  const r = await call('POST', '/cart/validate', { items: [{ variantId: variant.id, quantity: 3 }] });
  assert.equal(r.data.ok, false);
  assert.equal(r.data.problems[0].available, 1);
});

test('checkout recusa dados inválidos e envio sem endereço', async () => {
  assert.equal((await call('POST', '/orders', { customer: { name: 'A', phone: '1' }, items: [] })).status, 400);
  const r = await call('POST', '/orders', { customer: { name: 'Maria Teste', phone: '(00) 91234-0000' }, delivery: { method: 'envio' }, payment: 'pix', items: [{ variantId: 1, quantity: 1 }], consent: true });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /endereço/);
});

let orderId; let num; let vid;
test('checkout gera número do pedido, salva e monta a mensagem do WhatsApp', async () => {
  const { variant } = await variantOf('vestido-teste-editado', (v) => v.size === '2' && v.color === 'Rosa');
  vid = variant.id;
  const r = await order(vid, 2, { delivery: { method: 'envio', address: { cep: '64000-000', state: 'pi', city: 'Teresina', district: 'Centro', street: 'Rua Teste', number: '1' } } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  num = r.data.number;
  assert.equal(r.data.code, '#000016');
  assert.ok(r.data.whatsappUrl.startsWith('https://wa.me/5500000000000?text='));
  for (const t of [/Pedido: #000016/, /Tamanho: 2/, /Cor: Rosa/, /Quantidade: 2/, /Aguardo a confirmação/]) assert.match(r.data.message, t);
  orderId = (await call('GET', '/admin/orders?status=novo')).data.orders.find((o) => o.number === num).id;
  assert.equal(await qty(pid, vid), 5); // pedido novo não baixa estoque
  assert.equal((await order(vid, 1)).data.number, num + 1); // números únicos e em sequência
});

test('confirmação baixa o estoque UMA única vez', async () => {
  assert.equal((await call('PATCH', `/admin/orders/${orderId}/status`, { status: 'confirmado' })).status, 200);
  assert.equal(await qty(pid, vid), 3);
  for (const s of ['separando', 'enviado', 'confirmado']) await call('PATCH', `/admin/orders/${orderId}/status`, { status: s });
  assert.equal(await qty(pid, vid), 3);
  assert.equal((await call('PATCH', `/admin/orders/${orderId}/status`, { status: 'novo' })).status, 409);
});

test('cancelamento devolve o estoque UMA única vez e o pedido não reabre', async () => {
  assert.equal((await call('PATCH', `/admin/orders/${orderId}/status`, { status: 'cancelado' })).status, 200);
  assert.equal(await qty(pid, vid), 5);
  assert.equal((await call('PATCH', `/admin/orders/${orderId}/status`, { status: 'confirmado' })).status, 409);
  assert.equal(await qty(pid, vid), 5);
  const movs = (await call('GET', `/admin/inventory/movements?variantId=${vid}`)).data.filter((m) => m.order_code === '#000016');
  assert.deepEqual(movs.map((m) => m.reason).sort(), ['cancelamento', 'venda']);
});

test('confirmação é bloqueada se faltar estoque', async () => {
  const { variant } = await variantOf('vestido-teste-editado', (v) => v.size === '2' && v.color === 'Menta');
  const a = await order(variant.id); const b = await order(variant.id);
  const list = (await call('GET', '/admin/orders?status=novo')).data.orders;
  const id = (n) => list.find((o) => o.number === n).id;
  assert.equal((await call('PATCH', `/admin/orders/${id(a.data.number)}/status`, { status: 'confirmado' })).status, 200);
  const r = await call('PATCH', `/admin/orders/${id(b.data.number)}/status`, { status: 'confirmado' });
  assert.equal(r.status, 409);
  assert.match(r.data.error, /Estoque insuficiente/);
});

test('ajuste manual de estoque registra movimentação e não deixa ficar negativo', async () => {
  const r = await call('POST', '/admin/inventory/adjust', { variantId: vid, mode: 'entrada', quantity: 4, note: 'Chegada de mercadoria' });
  assert.equal(r.data.quantity, 9);
  assert.equal((await call('POST', '/admin/inventory/adjust', { variantId: vid, mode: 'saida', quantity: 99, note: 'Teste' })).status, 400);
  assert.equal((await call('GET', `/admin/inventory/movements?variantId=${vid}`)).data[0].reason, 'entrada');
});

test('cliente consulta o pedido com número + telefone', async () => {
  assert.equal((await call('POST', '/orders/lookup', { number: '#000016', phone: '00912340000' })).data.status, 'cancelado');
  assert.equal((await call('POST', '/orders/lookup', { number: '16', phone: '00999999999' })).status, 404);
});

test('LGPD: anonimizar cliente apaga dados pessoais e mantém os pedidos', async () => {
  const c = (await call('GET', '/admin/customers?q=Cliente Teste')).data[0];
  await call('POST', `/admin/customers/${c.id}/anonymize`);
  const d = (await call('GET', `/admin/customers/${c.id}`)).data;
  assert.equal(d.name, 'Cliente removida');
  assert.equal(d.address, null);
  assert.ok(d.orders.length > 0);
});

test('exclusão: com pedidos arquiva; sem pedidos apaga', async () => {
  assert.equal((await call('DELETE', `/admin/products/${pid}`)).data.archived, true);
  assert.equal((await call('GET', '/products/vestido-teste-editado')).status, 404);
  const n = await call('POST', '/admin/products', { name: 'Para apagar', categoryId: 1, gender: 'menina', priceCents: 100, sizes: ['U'], colors: [{ name: 'Rosa', hex: '#EFA8AC' }] });
  assert.equal((await call('DELETE', `/admin/products/${n.data.id}`)).data.deleted, true);
});

test('registro de atividades guarda as operações do painel', async () => {
  const acts = (await call('GET', '/admin/audit')).data.map((l) => `${l.action}:${l.entity}`);
  for (const a of ['login:usuario', 'criar:produto', 'editar:produto', 'alterar status:pedido', 'ajustar estoque:variacao', 'anonimizar (LGPD):cliente']) {
    assert.ok(acts.includes(a), `faltou ${a}`);
  }
});

test('upload recusa arquivo que não é imagem', async () => {
  const fake = `data:image/png;base64,${Buffer.from('não sou imagem').toString('base64')}`;
  assert.equal((await call('POST', '/admin/uploads', { dataUrl: fake })).status, 400);
});

test('restaurar demonstração volta ao estado inicial', async () => {
  assert.equal((await call('POST', '/admin/demo/reset')).status, 200);
  assert.equal((await call('GET', '/products')).data.length, 19);
  assert.equal((await call('GET', '/admin/orders')).data.orders.length, 15);
});

test('logout encerra a sessão', async () => {
  await call('POST', '/auth/logout');
  assert.equal((await call('GET', '/admin/dashboard')).status, 401);
});
