import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Printer, MessageCircle, CheckCircle2, PackageCheck, Truck, Home, XCircle, Info, Copy } from 'lucide-react';
import { adminApi } from '../../services/api.js';
import { useAdminData } from '../AdminApp.jsx';
import { useStore } from '../../hooks/useStore.jsx';
import { StatusBadge, ConfirmModal, Skeleton, Alert, Spinner, cx } from '../../components/ui.jsx';
import { brl, fmtDateTime, fmtPhone, whatsappLink, PAYMENT, DELIVERY, STATUS, sizeLabel } from '../../lib/format.js';

const NEXT = {
  novo: ['confirmado', 'Confirmar pedido', CheckCircle2, 'Dá baixa no estoque (uma única vez).'],
  confirmado: ['separando', 'Começar a separar', PackageCheck],
  separando: ['enviado', 'Marcar como enviado', Truck],
  enviado: ['entregue', 'Marcar como entregue', Home],
};
const MSG = {
  novo: (o) => `Olá, ${o.first}! Aqui é da Diva Baby. Recebemos seu pedido ${o.code} e já vamos conferir.`,
  confirmado: (o) => `Olá, ${o.first}! Seu pedido ${o.code} foi confirmado. Total: ${o.total}.`,
  separando: (o) => `Olá, ${o.first}! Seu pedido ${o.code} está sendo separado com carinho.`,
  enviado: (o) => `Olá, ${o.first}! Seu pedido ${o.code} foi enviado. Código de rastreio: `,
  entregue: (o) => `Olá, ${o.first}! Esperamos que tenha gostado do pedido ${o.code}. Qualquer coisa, estamos por aqui!`,
  cancelado: (o) => `Olá, ${o.first}! Sobre o seu pedido ${o.code}: `,
};

export default function OrderDetail() {
  const { id } = useParams();
  const { toast } = useStore();
  const { data: o, error, reload } = useAdminData(() => adminApi.order(id), [id]);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null);

  if (error) return <Alert type="error">{error.message}</Alert>;
  if (!o) return <Skeleton className="h-96" />;

  const c = o.customer_snapshot;
  const change = async (status) => {
    setBusy(true);
    try { const r = await adminApi.setOrderStatus(o.id, status); toast(r.message); setConfirm(null); reload(); }
    catch (e) { toast(e.message, 'error'); setConfirm(null); } finally { setBusy(false); }
  };
  // Confirmar (baixa de estoque) e cancelar pedem confirmação; os demais mudam direto
  const pick = (v) => (v === 'cancelado' || (v === 'confirmado' && !o.stock_deducted_at) ? setConfirm(v) : change(v));
  const next = NEXT[o.status];
  const waText = MSG[o.status]?.({ first: c.name.split(' ')[0], code: o.code, total: brl(o.total_cents) });
  const final = o.status === 'cancelado';

  return (
    <div>
      <Link to="/admin/pedidos" className="no-print mb-2 inline-flex min-h-10 items-center gap-1 text-sm font-bold text-muted hover:text-brand"><ArrowLeft className="size-4" />Pedidos</Link>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl">Pedido {o.code}</h1><StatusBadge status={o.status} />
        <span className="text-sm text-muted">feito em {fmtDateTime(o.created_at)}</span>
      </div>

      <div className="no-print card mb-4 flex flex-wrap items-center gap-2 p-4">
        {next && <button className="btn-primary btn-sm" disabled={busy} onClick={() => (next[0] === 'confirmado' ? setConfirm('confirmado') : change(next[0]))}>
          {busy ? <Spinner className="size-4" /> : (() => { const I = next[2]; return <I className="size-4" />; })()}{next[1]}</button>}
        {c.phone && <a className="btn btn-sm bg-[#25D366] text-white" href={whatsappLink(`55${c.phone}`, waText)} target="_blank" rel="noreferrer"><MessageCircle className="size-4" />Chamar no WhatsApp</a>}
        <button className="btn-ghost btn-sm" onClick={() => window.print()}><Printer className="size-4" />Imprimir</button>
        {!final && <button className="btn btn-sm ml-auto text-rose-600 hover:bg-rose-50" onClick={() => setConfirm('cancelado')}><XCircle className="size-4" />Cancelar pedido</button>}
        <label className="flex w-full items-center gap-2 text-sm sm:w-auto">
          <span className="font-bold text-muted">Status:</span>
          <select className="input min-h-10 w-auto py-0 text-sm" value={o.status} disabled={busy || final}
            onChange={(e) => pick(e.target.value)}>
            {Object.entries(STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
        </label>
        <p className="flex w-full items-center gap-2 text-xs text-muted"><Info className="size-4" />
          {o.stock_deducted_at ? `Estoque baixado em ${fmtDateTime(o.stock_deducted_at)}.` : 'O estoque é baixado ao confirmar o pedido.'}
          {o.stock_restored_at ? ` Devolvido em ${fmtDateTime(o.stock_restored_at)}.` : ''}
        </p>
      </div>

      <div className="print-area grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-5">
          <h2 className="mb-3 text-lg">Produtos</h2>
          <ul className="divide-y divide-line">
            {o.items.map((it) => (
              <li key={it.id} className="flex items-center gap-3 py-3">
                <div className="aspect-[4/5] w-12 shrink-0 overflow-hidden rounded-xl bg-petal">{it.thumb && <img src={it.thumb} alt="" className="size-full object-cover" />}</div>
                <div className="min-w-0 flex-1">
                  <b className="block leading-snug">{it.product_name}</b>
                  <span className="text-sm text-muted">Tamanho {sizeLabel(it.size)} · {it.color} · {it.quantity}× {brl(it.unit_price_cents)}</span>
                </div>
                <b className="whitespace-nowrap">{brl(it.unit_price_cents * it.quantity)}</b>
              </li>
            ))}
          </ul>
          <div className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><span>{brl(o.subtotal_cents)}</span></div>
            <div className="flex justify-between"><span>Frete</span><span>{o.delivery_method === 'retirada' ? 'Retirada' : o.shipping_cents == null ? 'A combinar' : brl(o.shipping_cents)}</span></div>
            <div className="flex justify-between text-base font-extrabold"><span>Total</span><span className="text-brand">{brl(o.total_cents)}{o.delivery_method === 'envio' && o.shipping_cents == null ? ' + frete' : ''}</span></div>
          </div>
        </section>

        <div className="space-y-4">
          <section className="card p-5 text-sm">
            <h2 className="mb-2 text-lg">Cliente</h2>
            <p className="font-bold">{c.name}</p>
            <p>{c.phone ? fmtPhone(c.phone) : '—'}</p>
            {o.customer_id && <Link to={`/admin/clientes/${o.customer_id}`} className="no-print mt-1 inline-block font-bold text-brand">Histórico da cliente →</Link>}
            <h3 className="mt-4 font-sans text-sm font-extrabold">Entrega</h3>
            <p>{DELIVERY[o.delivery_method]}{o.delivery_method === 'envio' ? ` — ${o.shipping_label}` : ''}</p>
            {c.address && <p className="mt-1">{c.address.street}, {c.address.number}{c.address.complement ? ` (${c.address.complement})` : ''}<br />{c.address.district} — {c.address.city}-{c.address.state}<br />CEP {c.address.cep}</p>}
            <h3 className="mt-4 font-sans text-sm font-extrabold">Pagamento</h3>
            <p>{PAYMENT[o.payment_method]} <span className="text-muted">({o.payment_status})</span></p>
            {o.notes && <><h3 className="mt-4 font-sans text-sm font-extrabold">Observação</h3><p>{o.notes}</p></>}
          </section>

          <section className="no-print card p-5">
            <h2 className="mb-3 text-lg">Histórico</h2>
            <ol className="relative space-y-4 border-l-2 border-line pl-5">
              {o.history.map((h, i) => (
                <li key={i} className="relative">
                  <span className={cx('absolute -left-[27px] top-1 size-3 rounded-full ring-4 ring-white', STATUS[h.status]?.dot)} />
                  <b className="text-sm">{STATUS[h.status]?.label}</b> <span className="text-xs text-muted">{fmtDateTime(h.created_at)}{h.user_name ? ` · ${h.user_name}` : ''}</span>
                  {h.note && <p className="text-xs text-muted">{h.note}</p>}
                </li>
              ))}
            </ol>
          </section>

          <details className="no-print card p-5">
            <summary className="cursor-pointer font-bold">Mensagem enviada pela cliente</summary>
            <pre className="mt-3 whitespace-pre-wrap rounded-2xl bg-emerald-50 p-3 font-sans text-xs">{o.message}</pre>
            <button className="btn-ghost btn-sm mt-2" onClick={() => navigator.clipboard?.writeText(o.message).then(() => toast('Mensagem copiada'))}><Copy className="size-4" />Copiar</button>
          </details>
        </div>
      </div>

      <ConfirmModal open={confirm === 'confirmado'} onClose={() => setConfirm(null)} onConfirm={() => change('confirmado')} busy={busy} confirmLabel="Confirmar e baixar estoque"
        title={`Confirmar o pedido ${o.code}?`} message="Os itens serão descontados do estoque agora. Essa baixa acontece uma única vez por pedido." />
      <ConfirmModal open={confirm === 'cancelado'} onClose={() => setConfirm(null)} onConfirm={() => change('cancelado')} busy={busy} danger confirmLabel="Cancelar pedido"
        title={`Cancelar o pedido ${o.code}?`} message={o.stock_deducted_at ? 'Os itens voltam para o estoque (uma única vez). Um pedido cancelado não pode ser reaberto.' : 'Um pedido cancelado não pode ser reaberto.'} />
    </div>
  );
}
