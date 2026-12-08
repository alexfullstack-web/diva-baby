// Teste rápido do fluxo completo pela API. Com o servidor rodando:  npm run test:api
const BASE = process.env.BASE_URL || 'http://localhost:3001';
let cookie = '';
async function call(path, { method = 'GET', body } = {}) {
  const res = await fetch(BASE + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', cookie },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  return { status: res.status, data: await res.json().catch(() => null) };
}
const ok = (cond, msg) => {
  if (!cond) { console.error('✗', msg); process.exitCode = 1; } else console.log('✓', msg);
};

const products = (await call('/products')).data;
ok(products.length >= 12, `${products.length} produtos ativos`);
const p = (await call(`/products/${products[0].slug}`)).data;
const sku = p.stock.find((s) => s.qty >= 2);
ok(!!sku, `produto ${p.name} tem tamanho com estoque`);

// validação
const bad = await call('/orders', { method: 'POST', body: { customer: { name: 'A', phone: '1' }, items: [] } });
ok(bad.status === 400, `pedido inválido rejeitado (${bad.data?.error})`);

// esgotado
const out = p.stock.find((s) => s.qty === 0);
if (out) {
  const r = await call('/orders', { method: 'POST', body: {
    customer: { name: 'Teste Esgotado', phone: '00911112222' }, delivery: { method: 'retirada' }, payment: 'pix',
    items: [{ productId: p.id, size: out.size, color: out.color, qty: 1 }], consent: true } });
  ok(r.status === 409, `item esgotado bloqueado (${r.data?.error})`);
}

const order = await call('/orders', { method: 'POST', body: {
  customer: { name: 'Cliente Teste', phone: '(00) 91234-5678', email: '' },
  delivery: { method: 'envio', address: { cep: '64000-000', street: 'Rua Teste', number: '1', district: 'Centro', city: 'Teresina', state: 'pi' } },
  payment: 'pix', items: [{ productId: p.id, size: sku.size, color: sku.color, qty: 2 }], notes: 'teste', consent: true } });
ok(order.status === 201 && order.data.code, `pedido criado ${order.data?.code}`);
ok(order.data.whatsappUrl.startsWith('https://wa.me/'), 'link do WhatsApp gerado');
console.log('\n' + order.data.message + '\n');

ok((await call('/admin/orders')).status === 401, 'painel bloqueado sem login');
ok((await call('/admin/login', { method: 'POST', body: { email: 'demo@divababy.local', password: 'errada' } })).status === 401, 'senha errada rejeitada');
ok((await call('/admin/login', { method: 'POST', body: { email: 'demo@divababy.local', password: 'Demo@2026' } })).status === 200, 'login da demonstração');

const list = (await call('/admin/orders?status=novo')).data;
const mine = list.orders.find((o) => o.code === order.data.code);
const before = (await call(`/admin/products/${p.id}`)).data.stock.find((s) => s.size === sku.size && s.color === sku.color).qty;
await call(`/admin/orders/${mine.id}/status`, { method: 'PATCH', body: { status: 'confirmado' } });
const after = (await call(`/admin/products/${p.id}`)).data.stock.find((s) => s.size === sku.size && s.color === sku.color).qty;
ok(after === before - 2, `confirmar baixou o estoque (${before} → ${after})`);
await call(`/admin/orders/${mine.id}/status`, { method: 'PATCH', body: { status: 'cancelado' } });
const back = (await call(`/admin/products/${p.id}`)).data.stock.find((s) => s.size === sku.size && s.color === sku.color).qty;
ok(back === before, `cancelar devolveu o estoque (${after} → ${back})`);

const dash = (await call('/admin/dashboard')).data;
ok(dash && typeof dash.month.soldCents === 'number', `painel: ${dash.month.orders} pedidos no mês, ${dash.lowStock.length} itens com estoque baixo`);
const cust = (await call('/admin/customers')).data;
ok(cust.some((c) => c.name === 'Cliente Teste'), 'cliente aparece na lista');
