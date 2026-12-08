import { DELIVERY_LABEL, PAYMENT_LABEL } from './defaults.js';

export const brl = (cents) =>
  (Number(cents || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const onlyDigits = (s) => String(s || '').replace(/\D/g, '');

export function formatPhone(digits) {
  const d = onlyDigits(digits).replace(/^55(?=\d{10,11}$)/, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}

// Mensagem que vai pronta para o WhatsApp da loja.
export function buildOrderMessage({ order, items, settings }) {
  const c = order.customer_snapshot;
  const lines = [];
  lines.push(`🛍️ *Novo pedido ${order.code}* — ${settings.store.name}`);
  lines.push('');
  lines.push('*Itens:*');
  for (const it of items) {
    lines.push(
      `• ${it.qty}x ${it.product_name} — Tam. ${it.size} — ${it.color} — ${brl(it.unit_price_cents * it.qty)}`
    );
  }
  lines.push('');
  lines.push(`Subtotal: ${brl(order.subtotal_cents)}`);
  if (order.delivery_method === 'envio') {
    lines.push(
      `Frete: ${order.shipping_cents == null ? 'a combinar' : brl(order.shipping_cents)}${
        order.shipping_label ? ` (${order.shipping_label})` : ''
      }`
    );
  }
  lines.push(`*Total: ${brl(order.total_cents)}*${order.shipping_cents == null && order.delivery_method === 'envio' ? ' + frete' : ''}`);
  lines.push('');
  lines.push(`Entrega: ${DELIVERY_LABEL[order.delivery_method]}`);
  lines.push(`Pagamento: ${PAYMENT_LABEL[order.payment_method]}`);
  lines.push('');
  lines.push('*Cliente:*');
  lines.push(`${c.name} — ${formatPhone(c.phone)}`);
  if (order.delivery_method === 'envio' && c.address) {
    const a = c.address;
    lines.push(
      `${a.street}, ${a.number}${a.complement ? ` (${a.complement})` : ''} — ${a.district}, ${a.city}-${a.state} — CEP ${a.cep}`
    );
  }
  if (order.notes) {
    lines.push('');
    lines.push(`Obs.: ${order.notes}`);
  }
  return lines.join('\n');
}

export function whatsappLink(number, text) {
  return `https://wa.me/${onlyDigits(number)}?text=${encodeURIComponent(text)}`;
}
