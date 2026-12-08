import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAdminData, StatusPill } from './AdminApp.jsx';
import { brl, fmtDate, fmtPhone, whatsappUrl, STATUS_LABEL, PAYMENT_LABEL, DELIVERY_LABEL } from '../lib/format.js';
import { IconWhats } from '../components/Icons.jsx';

const FLOW = ['novo', 'confirmado', 'separando', 'enviado', 'entregue'];
const NEXT_TEXT = {
  confirmado: 'Confirmar pedido (dá baixa no estoque)',
  separando: 'Marcar como separando',
  enviado: 'Marcar como enviado',
  entregue: 'Marcar como entregue',
};
const CUSTOMER_MSG = {
  novo: (o) => `Olá, ${o.first}! Aqui é da Diva Baby 💗 Recebemos seu pedido ${o.code}. Já vamos conferir e te confirmar!`,
  confirmado: (o) => `Olá, ${o.first}! Seu pedido ${o.code} foi confirmado 💗 Total: ${o.total}.`,
  separando: (o) => `Olá, ${o.first}! Seu pedido ${o.code} está sendo separado com carinho 🎀`,
  enviado: (o) => `Olá, ${o.first}! Seu pedido ${o.code} foi enviado 🚚 Código de rastreio: `,
  entregue: (o) => `Olá, ${o.first}! Esperamos que tenha amado o pedido ${o.code} 💗 Qualquer coisa, estamos por aqui!`,
  cancelado: (o) => `Olá, ${o.first}! Sobre o seu pedido ${o.code}: `,
};

export default function OrderDetail() {
  const { id } = useParams();
  const { data: o, error, reload } = useAdminData(`/admin/orders/${id}`);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  if (error) return <p className="alert">{error}</p>;
  if (!o) return <div className="skeleton" style={{ height: 300 }} />;

  const c = o.customer_snapshot;
  const setStatus = async (status) => {
    if (status === 'cancelado' && !confirm('Cancelar este pedido? Se já teve baixa, o estoque será devolvido.')) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await api(`/admin/orders/${o.id}/status`, { method: 'PATCH', body: { status } });
      setMsg({ ok: true, text: r.message || 'Status atualizado.' });
      reload();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const idx = FLOW.indexOf(o.status);
  const next = idx >= 0 && idx < FLOW.length - 1 ? FLOW[idx + 1] : null;
  const phone = c.phone ? `55${c.phone}` : '';
  const waText = CUSTOMER_MSG[o.status]?.({ first: c.name.split(' ')[0], code: o.code, total: brl(o.total_cents) });

  return (
    <div className="adm-page">
      <Link to="/admin/pedidos" className="back">← Pedidos</Link>
      <div className="page-head">
        <h1>Pedido {o.code}</h1>
        <StatusPill status={o.status} />
      </div>
      <p className="muted">Feito em {fmtDate(o.created_at)}</p>

      {msg && <p className={msg.ok ? 'ok-msg' : 'alert'}>{msg.text}</p>}

      <div className="adm-card actions-card">
        {next && <button className="btn" disabled={busy} onClick={() => setStatus(next)}>{NEXT_TEXT[next]}</button>}
        {phone && (
          <a className="btn btn-wa" href={whatsappUrl(phone, waText)} target="_blank" rel="noreferrer">
            <IconWhats width={20} height={20} /> Chamar cliente no WhatsApp
          </a>
        )}
        <label className="field inline-field">
          <span>Alterar status</span>
          <select value={o.status} disabled={busy} onChange={(e) => setStatus(e.target.value)}>
            {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <p className="muted small">
          {o.stock_deducted ? '✓ Estoque já baixado para este pedido.' : 'O estoque é baixado automaticamente quando o pedido é confirmado.'}
        </p>
      </div>

      <div className="adm-cols">
        <div className="adm-card">
          <h2>Itens</h2>
          <ul className="items">
            {o.items.map((it) => (
              <li key={it.id}>
                <span><b>{it.qty}×</b> {it.product_name}<br /><small className="muted">Tam. {it.size} · {it.color}</small></span>
                <b>{brl(it.unit_price_cents * it.qty)}</b>
              </li>
            ))}
          </ul>
          <div className="sum-row"><span>Subtotal</span><span>{brl(o.subtotal_cents)}</span></div>
          <div className="sum-row"><span>Frete</span><span>{o.delivery_method === 'retirada' ? '—' : o.shipping_cents == null ? 'A combinar' : brl(o.shipping_cents)}</span></div>
          <div className="sum-row total"><span>Total</span><strong>{brl(o.total_cents)}</strong></div>
        </div>

        <div className="adm-card">
          <h2>Cliente e entrega</h2>
          <p><b>{c.name}</b><br />{fmtPhone(c.phone)}{c.email && <><br />{c.email}</>}</p>
          <p><b>Entrega:</b> {DELIVERY_LABEL[o.delivery_method]}{o.shipping_label && o.delivery_method === 'envio' ? ` — ${o.shipping_label}` : ''}</p>
          {c.address && (
            <p>{c.address.street}, {c.address.number}{c.address.complement ? ` (${c.address.complement})` : ''}<br />
              {c.address.district} — {c.address.city}-{c.address.state}<br />CEP {c.address.cep}</p>
          )}
          <p><b>Pagamento:</b> {PAYMENT_LABEL[o.payment_method]} <span className="muted">({o.payment_status})</span></p>
          {o.notes && <p><b>Obs.:</b> {o.notes}</p>}
          {o.customer_id && <Link to={`/admin/clientes/${o.customer_id}`}>Ver histórico da cliente →</Link>}
        </div>
      </div>

      <div className="adm-card">
        <h2>Histórico</h2>
        <ul className="timeline">
          {o.history.map((h, i) => (
            <li key={i}><StatusPill status={h.status} /> <span>{fmtDate(h.at)}</span> <small className="muted">por {h.by}{h.note ? ` · ${h.note}` : ''}</small></li>
          ))}
        </ul>
      </div>
    </div>
  );
}
