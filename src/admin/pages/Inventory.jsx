import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, History, PackageX, AlertTriangle, Boxes, ArrowDownCircle, ArrowUpCircle } from 'lucide-react';
import { adminApi, clearCache } from '../../services/api.js';
import { useAdminData, PageHeader } from '../AdminApp.jsx';
import { useStore } from '../../hooks/useStore.jsx';
import { Modal, Field, StockBadge, Skeleton, Alert, EmptyState, Spinner, cx } from '../../components/ui.jsx';
import { fmtDateTime, sizeLabel } from '../../lib/format.js';

const REASON = { venda: 'Venda', cancelamento: 'Cancelamento', ajuste: 'Ajuste', entrada: 'Entrada', cadastro: 'Cadastro' };

export default function Inventory() {
  const { toast } = useStore();
  const [sp, setSp] = useSearchParams();
  const filter = sp.get('filtro') || '';
  const [tab, setTab] = useState('estoque');
  const [q, setQ] = useState('');
  const inv = useAdminData(() => adminApi.inventory({ filter: filter || undefined, q: q || undefined }), [filter, q]);
  const mov = useAdminData(() => (tab === 'movimentacoes' ? adminApi.movements() : Promise.resolve(null)), [tab]);
  const [adj, setAdj] = useState(null);
  const [form, setForm] = useState({ mode: 'entrada', quantity: 1, note: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const open = (row) => { setAdj(row); setForm({ mode: 'entrada', quantity: 1, note: '' }); setErr(''); };
  const save = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await adminApi.adjustStock({ variantId: adj.variant_id, mode: form.mode, quantity: Number(form.quantity), note: form.note });
      clearCache(); toast(r.unchanged ? 'Nada mudou no estoque' : `Estoque atualizado: ${r.quantity} un`); setAdj(null); inv.reload();
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  const preview = adj ? (form.mode === 'entrada' ? adj.quantity + Number(form.quantity || 0) : form.mode === 'saida' ? adj.quantity - Number(form.quantity || 0) : Number(form.quantity || 0)) : 0;
  const sum = inv.data?.summary;

  return (
    <>
      <PageHeader title="Estoque" subtitle="Controle por produto, tamanho e cor. A venda confirmada dá baixa automática." />
      {sum && (
        <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
          <button onClick={() => setSp({ filtro: 'baixo' })} className={cx('card p-3 text-left transition sm:p-4', filter === 'baixo' && 'ring-2 ring-amber-400')}>
            <AlertTriangle className="size-5 text-amber-600" /><b className="mt-1 block font-display text-2xl">{sum.low}</b><span className="text-xs text-muted">Estoque baixo</span></button>
          <button onClick={() => setSp({ filtro: 'sem-estoque' })} className={cx('card p-3 text-left transition sm:p-4', filter === 'sem-estoque' && 'ring-2 ring-rose-400')}>
            <PackageX className="size-5 text-rose-600" /><b className="mt-1 block font-display text-2xl">{sum.zero}</b><span className="text-xs text-muted">Variações sem estoque</span></button>
          <div className="card p-3 sm:p-4"><Boxes className="size-5 text-mint-dark" /><b className="mt-1 block font-display text-2xl">{sum.sold_out_products}</b><span className="text-xs text-muted">Produtos esgotados</span></div>
        </div>
      )}
      <div className="mb-3 flex flex-wrap gap-2">
        <button className={cx('chip', tab === 'estoque' && 'chip-on')} onClick={() => setTab('estoque')}><Boxes className="size-4" />Estoque</button>
        <button className={cx('chip', tab === 'movimentacoes' && 'chip-on')} onClick={() => setTab('movimentacoes')}><History className="size-4" />Movimentações</button>
        {tab === 'estoque' && (
          <>
            <span className="mx-1 hidden h-11 w-px bg-line sm:block" />
            {[['', 'Todos'], ['baixo', 'Baixo'], ['sem-estoque', 'Sem estoque']].map(([v, l]) => <button key={v} className={cx('chip', filter === v && 'chip-on')} onClick={() => setSp(v ? { filtro: v } : {})}>{l}</button>)}
          </>
        )}
      </div>

      {tab === 'estoque' ? (
        <>
          <label className="relative mb-3 block"><Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" /><span className="sr-only">Buscar</span>
            <input className="input pl-11" placeholder="Filtrar por produto" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          {inv.error && <Alert type="error">{inv.error.message}</Alert>}
          {inv.loading && !inv.data ? <Skeleton className="h-64" /> : !inv.data?.rows.length ? <EmptyState icon={Boxes} title="Nada por aqui" text="Nenhuma variação com este filtro." /> : (
            <div className="card overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-petal/60 text-xs uppercase tracking-wide text-muted"><tr>{['Produto', 'Tam.', 'Cor', 'Quantidade', ''].map((h) => <th key={h} className="px-3 py-3 font-extrabold">{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-line">
                  {inv.data.rows.map((r) => (
                    <tr key={r.variant_id} className={cx(!r.is_active && 'opacity-50')}>
                      <td className="px-3 py-2.5"><Link className="font-bold hover:text-brand" to={`/admin/produtos/${r.product_id}`}>{r.name}</Link>
                        <span className="block text-xs text-muted">{r.category}{r.product_total === 0 ? ' · produto esgotado' : ''}</span></td>
                      <td className="px-3 py-2.5 font-bold">{sizeLabel(r.size)}</td>
                      <td className="px-3 py-2.5"><span className="inline-flex items-center gap-1.5 whitespace-nowrap"><span className="size-3 rounded-full ring-1 ring-black/10" style={{ background: r.color_hex }} />{r.color}</span></td>
                      <td className="px-3 py-2.5"><StockBadge quantity={r.quantity} threshold={inv.data.threshold} /></td>
                      <td className="px-3 py-2.5 text-right"><button className="btn-ghost btn-sm" onClick={() => open(r)}><SlidersHorizontal className="size-4" />Ajustar</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        mov.loading || !mov.data ? <Skeleton className="h-64" /> : (
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-petal/60 text-xs uppercase tracking-wide text-muted"><tr>{['Data', 'Produto', 'Movimento', 'Saldo', 'Motivo', 'Por'].map((h) => <th key={h} className="px-3 py-3 font-extrabold">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {mov.data.map((m) => (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs">{fmtDateTime(m.created_at)}</td>
                    <td className="px-3 py-2.5"><b>{m.product_name}</b><span className="block text-xs text-muted">Tam. {sizeLabel(m.size)} · {m.color}</span></td>
                    <td className={cx('whitespace-nowrap px-3 py-2.5 font-extrabold', m.delta < 0 ? 'text-rose-600' : 'text-mint-dark')}>
                      {m.delta < 0 ? <ArrowDownCircle className="mr-1 inline size-4" /> : <ArrowUpCircle className="mr-1 inline size-4" />}{m.delta > 0 ? `+${m.delta}` : m.delta}</td>
                    <td className="px-3 py-2.5">{m.balance_after}</td>
                    <td className="px-3 py-2.5"><b>{REASON[m.reason]}</b>{m.order_code && <> · {m.order_code}</>}<span className="block text-xs text-muted">{m.note}</span></td>
                    <td className="px-3 py-2.5 text-xs">{m.user_name || 'Loja virtual'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      <Modal open={!!adj} onClose={() => setAdj(null)} title="Ajustar estoque">
        {adj && (
          <form onSubmit={save} className="space-y-4">
            <p className="text-sm"><b>{adj.name}</b> · Tam. {sizeLabel(adj.size)} · {adj.color}<br /><span className="text-muted">Saldo atual: {adj.quantity}</span></p>
            <div className="grid grid-cols-3 gap-2">
              {[['entrada', 'Entrada'], ['saida', 'Saída'], ['definir', 'Contagem']].map(([v, l]) => <button type="button" key={v} className={cx('chip justify-center', form.mode === v && 'chip-on')} onClick={() => setForm({ ...form, mode: v })}>{l}</button>)}
            </div>
            <Field label={form.mode === 'definir' ? 'Quantidade contada' : 'Quantidade'}><input className="input" type="number" min="0" inputMode="numeric" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></Field>
            <Field label="Motivo (fica registrado)"><input className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Ex.: chegada de mercadoria, peça com defeito, contagem" required minLength={3} /></Field>
            <p className={cx('text-sm font-bold', preview < 0 ? 'text-rose-600' : 'text-mint-dark')}>Novo saldo: {preview}</p>
            {err && <Alert type="error">{err}</Alert>}
            <div className="flex justify-end gap-2"><button type="button" className="btn-ghost btn-sm" onClick={() => setAdj(null)}>Cancelar</button>
              <button className="btn-primary btn-sm" disabled={busy || preview < 0}>{busy && <Spinner className="size-4" />}Salvar ajuste</button></div>
          </form>
        )}
      </Modal>
    </>
  );
}
