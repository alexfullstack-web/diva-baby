import { tx, query } from '../db.js';
import { DEDUCTED_STATUSES, ORDER_STATUSES, STATUS_LABEL } from './defaults.js';
import { quoteShipping } from './shipping.js';
import { createCheckout } from './payments.js';
import { buildOrderMessage, whatsappLink } from './format.js';

export class OrderError extends Error {
  constructor(message, status = 400, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Cria o pedido. Confere preço e estoque no servidor (nunca confia no carrinho do navegador). */
export async function createOrder(input, settings) {
  const enabled = settings.payments;
  if (!enabled[input.payment]) throw new OrderError('Forma de pagamento indisponível.');

  const result = await tx(async (db) => {
    // 1. Carrega produtos e confere disponibilidade
    const ids = [...new Set(input.items.map((i) => i.productId))];
    const { rows: prods } = await db.query(
      'SELECT id, name, price_cents, promo_price_cents, is_active FROM products WHERE id = ANY($1::int[])',
      [ids]
    );
    const byId = new Map(prods.map((p) => [p.id, p]));
    const items = [];
    const problems = [];
    // agrupa linhas repetidas (mesmo produto/tamanho/cor)
    const grouped = new Map();
    for (const it of input.items) {
      const k = `${it.productId}|${it.size}|${it.color}`;
      grouped.set(k, { ...it, qty: (grouped.get(k)?.qty || 0) + it.qty });
    }
    for (const it of grouped.values()) {
      const p = byId.get(it.productId);
      if (!p || !p.is_active) {
        problems.push('Um dos produtos não está mais disponível.');
        continue;
      }
      const { rows } = await db.query(
        'SELECT qty FROM stock WHERE product_id = $1 AND size = $2 AND color = $3',
        [it.productId, it.size, it.color]
      );
      const available = rows[0]?.qty ?? 0;
      if (available < it.qty) {
        problems.push(
          available === 0
            ? `${p.name} (tam. ${it.size}, ${it.color}) esgotou.`
            : `${p.name} (tam. ${it.size}, ${it.color}): só temos ${available} em estoque.`
        );
        continue;
      }
      items.push({
        product_id: p.id,
        product_name: p.name,
        size: it.size,
        color: it.color,
        qty: it.qty,
        unit_price_cents: p.promo_price_cents ?? p.price_cents,
      });
    }
    if (problems.length) throw new OrderError(problems[0], 409, problems);

    const subtotal = items.reduce((s, i) => s + i.unit_price_cents * i.qty, 0);

    // 2. Frete
    let shippingCents = 0;
    let shippingLabel = 'Retirada na loja';
    const addr = input.delivery.method === 'envio' ? input.delivery.address : null;
    if (addr) {
      const q = await quoteShipping({ cep: addr.cep, subtotalCents: subtotal, settings, items });
      if (q.error) throw new OrderError(q.error);
      shippingCents = q.cents; // pode ser null = a combinar
      shippingLabel = q.label;
    }
    const total = subtotal + (shippingCents || 0);

    // 3. Cliente (atualiza se o telefone já existe)
    const c = input.customer;
    const address = addr
      ? { ...addr, cep: addr.cep.replace(/(\d{5})(\d{3})/, '$1-$2') }
      : null;
    const { rows: custRows } = await db.query(
      `INSERT INTO customers (name, phone, email, address, consent_at)
       VALUES ($1, $2, NULLIF($3,''), $4, now())
       ON CONFLICT (phone) DO UPDATE SET
         name = EXCLUDED.name,
         email = COALESCE(EXCLUDED.email, customers.email),
         address = COALESCE(EXCLUDED.address, customers.address),
         consent_at = now(),
         anonymized = FALSE
       RETURNING id`,
      [c.name, c.phone, c.email || '', address ? JSON.stringify(address) : null]
    );
    const customerId = custRows[0].id;

    const snapshot = { name: c.name, phone: c.phone, email: c.email || null, address };
    const history = [{ status: 'novo', at: new Date().toISOString(), by: 'cliente' }];
    const { rows: orderRows } = await db.query(
      `INSERT INTO orders (customer_id, status, delivery_method, shipping_cents, shipping_label,
         payment_method, subtotal_cents, total_cents, customer_snapshot, notes, history)
       VALUES ($1,'novo',$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [
        customerId,
        input.delivery.method,
        shippingCents,
        shippingLabel,
        input.payment,
        subtotal,
        total,
        JSON.stringify(snapshot),
        input.notes || null,
        JSON.stringify(history),
      ]
    );
    let order = orderRows[0];
    const code = `DB${String(order.id).padStart(5, '0')}`;
    ({ rows: [order] } = await db.query('UPDATE orders SET code = $1 WHERE id = $2 RETURNING *', [code, order.id]));

    for (const it of items) {
      await db.query(
        `INSERT INTO order_items (order_id, product_id, product_name, size, color, qty, unit_price_cents)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [order.id, it.product_id, it.product_name, it.size, it.color, it.qty, it.unit_price_cents]
      );
    }
    return { order, items };
  });

  const checkout = await createCheckout({ ...result, customer: result.order.customer_snapshot, settings });
  const message = buildOrderMessage({ ...result, settings });
  return {
    code: result.order.code,
    totalCents: result.order.total_cents,
    message,
    whatsappUrl: whatsappLink(settings.store.whatsapp, message),
    checkout,
  };
}

/** Muda o status. Ao confirmar, dá baixa no estoque; ao cancelar, devolve. */
export async function changeStatus(orderId, newStatus, adminName) {
  if (!ORDER_STATUSES.includes(newStatus)) throw new OrderError('Status inválido.');
  return tx(async (db) => {
    const { rows } = await db.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
    const order = rows[0];
    if (!order) throw new OrderError('Pedido não encontrado.', 404);
    if (order.status === newStatus) return order;

    const { rows: items } = await db.query('SELECT * FROM order_items WHERE order_id = $1', [orderId]);
    let deducted = order.stock_deducted;
    const notes = [];

    if (DEDUCTED_STATUSES.includes(newStatus) && !deducted) {
      // baixa de estoque — falha se algum item não tiver quantidade suficiente
      for (const it of items) {
        if (!it.product_id) continue;
        const r = await db.query(
          `UPDATE stock SET qty = qty - $4
           WHERE product_id = $1 AND size = $2 AND color = $3 AND qty >= $4 RETURNING qty`,
          [it.product_id, it.size, it.color, it.qty]
        );
        if (!r.rows.length) {
          throw new OrderError(
            `Estoque insuficiente para ${it.product_name} (tam. ${it.size}, ${it.color}). Ajuste o estoque antes de confirmar.`,
            409
          );
        }
      }
      deducted = true;
      notes.push('estoque baixado');
    } else if (newStatus === 'cancelado' && deducted) {
      for (const it of items) {
        if (!it.product_id) continue;
        await db.query(
          `INSERT INTO stock (product_id, size, color, qty) VALUES ($1,$2,$3,$4)
           ON CONFLICT (product_id, size, color) DO UPDATE SET qty = stock.qty + EXCLUDED.qty`,
          [it.product_id, it.size, it.color, it.qty]
        );
      }
      deducted = false;
      notes.push('estoque devolvido');
    } else if (newStatus === 'novo' && deducted) {
      throw new OrderError('Este pedido já teve baixa de estoque. Para desfazer, cancele o pedido.');
    }

    const history = [...(order.history || []), {
      status: newStatus,
      at: new Date().toISOString(),
      by: adminName,
      note: notes.join(', ') || undefined,
    }];
    const { rows: upd } = await db.query(
      `UPDATE orders SET status = $2, stock_deducted = $3, history = $4, updated_at = now()
       WHERE id = $1 RETURNING *`,
      [orderId, newStatus, deducted, JSON.stringify(history)]
    );
    return { ...upd[0], message: `Status alterado para ${STATUS_LABEL[newStatus]}${notes.length ? ` (${notes.join(', ')})` : ''}.` };
  });
}

export async function getOrderWithItems(id) {
  const { rows } = await query('SELECT * FROM orders WHERE id = $1', [id]);
  if (!rows[0]) return null;
  const items = await query(
    `SELECT oi.*, p.slug, p.images, p.category_id FROM order_items oi
     LEFT JOIN products p ON p.id = oi.product_id WHERE order_id = $1 ORDER BY oi.id`,
    [id]
  );
  return { ...rows[0], items: items.rows };
}
