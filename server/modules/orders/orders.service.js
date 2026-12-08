import { query, transaction } from '../../db/client.js';
import { HttpError, brl, formatPhone, onlyDigits, orderCode } from '../../utils/http.js';
import { DEDUCTED_STATUSES, ORDER_STATUSES, STATUS_LABEL, PAYMENT_LABEL } from '../settings/defaults.js';
import { quoteShipping } from '../../integrations/shipping.js';
import { createCheckout } from '../../integrations/payments.js';

/** Confere preço e estoque atuais de cada item (nunca confia no navegador). */
export async function checkItems(db, items) {
  const grouped = new Map();
  for (const it of items) {
    grouped.set(it.variantId, (grouped.get(it.variantId) || 0) + it.quantity);
  }
  const ids = [...grouped.keys()];
  const { rows } = await db.query(
    `SELECT v.id AS variant_id, v.size, v.color, v.active AS v_active, p.id AS product_id, p.name, p.is_active,
            COALESCE(p.promo_price_cents, p.price_cents) AS price, COALESCE(i.quantity,0) AS stock
     FROM product_variants v JOIN products p ON p.id = v.product_id LEFT JOIN inventory i ON i.variant_id = v.id
     WHERE v.id = ANY($1::int[])`,
    [ids]
  );
  const byId = new Map(rows.map((r) => [r.variant_id, r]));
  const lines = [];
  const problems = [];
  for (const [variantId, quantity] of grouped) {
    const r = byId.get(variantId);
    if (!r || !r.is_active || !r.v_active) {
      problems.push({ variantId, available: 0, message: 'Um produto do carrinho não está mais disponível.' });
      continue;
    }
    if (r.stock < quantity) {
      problems.push({
        variantId,
        available: r.stock,
        message: r.stock === 0
          ? `${r.name} (tam. ${r.size}, ${r.color}) esgotou.`
          : `${r.name} (tam. ${r.size}, ${r.color}): temos só ${r.stock} em estoque.`,
      });
      continue;
    }
    lines.push({ variantId, productId: r.product_id, name: r.name, size: r.size, color: r.color, quantity, unitPriceCents: r.price });
  }
  return { lines, problems };
}

/** Mensagem que vai pronta para o WhatsApp da loja (modelo definido pela loja). */
export function buildWhatsappMessage(order, items) {
  const c = order.customer_snapshot;
  const L = ['Olá! Gostaria de confirmar meu pedido na Diva Baby.', '', `🧾 Pedido: ${orderCode(order.number)}`, '', '🛍️ Produtos:'];
  for (const it of items) {
    L.push(`- ${it.product_name}`, `  Tamanho: ${it.size === 'U' ? 'Único' : it.size}`, `  Cor: ${it.color}`,
      `  Quantidade: ${it.quantity}`, `  Valor: ${brl(it.unit_price_cents * it.quantity)}`);
  }
  L.push('', `💰 Subtotal: ${brl(order.subtotal_cents)}`);
  if (order.delivery_method === 'envio') {
    L.push(`🚚 Entrega: Envio — frete ${order.shipping_cents == null ? 'a combinar' : brl(order.shipping_cents)}`);
  } else {
    L.push('🚚 Entrega: Retirar na loja — Floriano');
  }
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

export const whatsappUrl = (number, text) => `https://wa.me/${onlyDigits(number)}?text=${encodeURIComponent(text)}`;

export async function createOrder(input, settings) {
  if (!settings.payments[input.payment]) throw new HttpError(400, 'Forma de pagamento indisponível.');

  const result = await transaction(async (t) => {
    const { lines, problems } = await checkItems(t, input.items);
    if (problems.length) throw new HttpError(409, problems[0].message, problems);

    const subtotal = lines.reduce((s, l) => s + l.unitPriceCents * l.quantity, 0);
    let shippingCents = 0;
    let shippingLabel = 'Retirada na loja';
    const a = input.delivery.method === 'envio' ? input.delivery.address : null;
    if (a) {
      const q = await quoteShipping({ cep: a.cep, subtotalCents: subtotal, settings, items: lines });
      if (q.error) throw new HttpError(400, q.error);
      shippingCents = q.cents; // null = a combinar
      shippingLabel = q.label;
    }
    const address = a ? { ...a, cep: a.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2') } : null;
    const c = input.customer;

    const { rows: cust } = await t.query(
      `INSERT INTO customers (name, phone, address, consent_at) VALUES ($1,$2,$3, now())
       ON CONFLICT (phone) DO UPDATE SET name = EXCLUDED.name,
         address = COALESCE(EXCLUDED.address, customers.address), consent_at = now(), anonymized_at = NULL
       RETURNING id`,
      [c.name, c.phone, address ? JSON.stringify(address) : null]
    );
    const { rows: [{ n }] } = await t.query("SELECT nextval('order_number_seq')::int AS n");
    const snapshot = { name: c.name, phone: c.phone, address };
    const { rows: [order] } = await t.query(
      `INSERT INTO orders (number, customer_id, delivery_method, shipping_cents, shipping_label, payment_method,
         subtotal_cents, total_cents, customer_snapshot, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [n, cust[0].id, input.delivery.method, shippingCents, shippingLabel, input.payment, subtotal,
        subtotal + (shippingCents || 0), JSON.stringify(snapshot), input.notes || null]
    );
    const items = [];
    for (const l of lines) {
      const { rows } = await t.query(
        `INSERT INTO order_items (order_id, product_id, variant_id, product_name, size, color, quantity, unit_price_cents)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [order.id, l.productId, l.variantId, l.name, l.size, l.color, l.quantity, l.unitPriceCents]
      );
      items.push(rows[0]);
    }
    await t.query("INSERT INTO order_status_history (order_id, status, note) VALUES ($1, 'novo', 'Pedido feito pela loja virtual')", [order.id]);
    return { order, items };
  });

  await createCheckout({ ...result, settings }); // manual: nenhuma cobrança
  const message = buildWhatsappMessage(result.order, result.items);
  return {
    number: result.order.number,
    code: orderCode(result.order.number),
    totalCents: result.order.total_cents,
    shippingPending: result.order.delivery_method === 'envio' && result.order.shipping_cents == null,
    message,
    whatsappUrl: whatsappUrl(settings.store.whatsapp, message),
  };
}

/**
 * Altera o status com as regras de estoque:
 * - primeira vez que entra em Confirmado/Separando/Enviado/Entregue → baixa (uma única vez);
 * - Cancelado depois da baixa → devolve (uma única vez);
 * - pedido cancelado não pode ser reaberto (evita baixa em duplicidade).
 */
export async function changeStatus(orderId, status, user, note) {
  if (!ORDER_STATUSES.includes(status)) throw new HttpError(400, 'Status inválido.');
  return transaction(async (t) => {
    const { rows } = await t.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
    const order = rows[0];
    if (!order) throw new HttpError(404, 'Pedido não encontrado.');
    if (order.status === status) return { order, message: 'O pedido já está neste status.' };
    if (order.status === 'cancelado') throw new HttpError(409, 'Pedido cancelado não pode ser reaberto. Crie um novo pedido.');
    if (status === 'novo' && order.stock_deducted_at) {
      throw new HttpError(409, 'Este pedido já teve baixa de estoque. Para desfazer, cancele o pedido.');
    }
    const { rows: items } = await t.query('SELECT * FROM order_items WHERE order_id = $1', [orderId]);
    const notes = [];

    if (DEDUCTED_STATUSES.includes(status) && !order.stock_deducted_at) {
      for (const it of items) {
        if (!it.variant_id) continue;
        const r = await t.query(
          `UPDATE inventory SET quantity = quantity - $2, updated_at = now()
           WHERE variant_id = $1 AND quantity >= $2 RETURNING quantity`,
          [it.variant_id, it.quantity]
        );
        if (!r.rows.length) {
          throw new HttpError(409, `Estoque insuficiente de ${it.product_name} (tam. ${it.size}, ${it.color}). Ajuste o estoque antes de confirmar.`);
        }
        await t.query(
          `INSERT INTO inventory_movements (variant_id, product_name, size, color, delta, balance_after, reason, order_id, user_id, note)
           VALUES ($1,$2,$3,$4,$5,$6,'venda',$7,$8,$9)`,
          [it.variant_id, it.product_name, it.size, it.color, -it.quantity, r.rows[0].quantity, orderId, user?.id ?? null, `Pedido ${orderCode(order.number)}`]
        );
      }
      await t.query('UPDATE orders SET stock_deducted_at = now() WHERE id = $1', [orderId]);
      notes.push('estoque baixado');
    }

    if (status === 'cancelado' && order.stock_deducted_at && !order.stock_restored_at) {
      for (const it of items) {
        if (!it.variant_id) continue;
        const r = await t.query(
          'UPDATE inventory SET quantity = quantity + $2, updated_at = now() WHERE variant_id = $1 RETURNING quantity',
          [it.variant_id, it.quantity]
        );
        if (!r.rows.length) continue;
        await t.query(
          `INSERT INTO inventory_movements (variant_id, product_name, size, color, delta, balance_after, reason, order_id, user_id, note)
           VALUES ($1,$2,$3,$4,$5,$6,'cancelamento',$7,$8,$9)`,
          [it.variant_id, it.product_name, it.size, it.color, it.quantity, r.rows[0].quantity, orderId, user?.id ?? null, `Cancelamento do pedido ${orderCode(order.number)}`]
        );
      }
      await t.query('UPDATE orders SET stock_restored_at = now() WHERE id = $1', [orderId]);
      notes.push('estoque devolvido');
    }

    const { rows: [updated] } = await t.query(
      'UPDATE orders SET status = $2, updated_at = now() WHERE id = $1 RETURNING *', [orderId, status]);
    await t.query('INSERT INTO order_status_history (order_id, status, note, user_id) VALUES ($1,$2,$3,$4)',
      [orderId, status, [note, ...notes].filter(Boolean).join(' · ') || null, user?.id ?? null]);
    return { order: updated, message: `Status alterado para ${STATUS_LABEL[status]}${notes.length ? ` (${notes.join(', ')})` : ''}.` };
  });
}

export async function getOrder(id) {
  const { rows } = await query('SELECT * FROM orders WHERE id = $1', [id]);
  if (!rows[0]) return null;
  const [items, history] = await Promise.all([
    query(`SELECT oi.*, p.slug, (SELECT thumb_url FROM product_images pi WHERE pi.product_id = oi.product_id
             AND (pi.color = oi.color OR pi.color IS NULL) ORDER BY (pi.color IS NULL), sort LIMIT 1) AS thumb
           FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id WHERE oi.order_id = $1 ORDER BY oi.id`, [id]),
    query(`SELECT h.status, h.note, h.created_at, u.name AS user_name FROM order_status_history h
           LEFT JOIN users u ON u.id = h.user_id WHERE h.order_id = $1 ORDER BY h.created_at, h.id`, [id]),
  ]);
  const order = rows[0];
  return { ...order, code: orderCode(order.number), items: items.rows, history: history.rows, message: buildWhatsappMessage(order, items.rows) };
}
