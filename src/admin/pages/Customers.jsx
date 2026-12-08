import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Search, Users, ArrowLeft, MessageCircle, ShieldAlert, ShieldCheck, Timer } from 'lucide-react';
import { adminApi } from '../../services/api.js';
import { useAdminData, useAuth, PageHeader } from '../AdminApp.jsx';
import { useStore } from '../../hooks/useStore.jsx';
import { StatusBadge, ConfirmModal, EmptyState, Skeleton, Alert } from '../../components/ui.jsx';
import { brl, fmtDate, fmtDateTime, fmtPhone, whatsappLink, sizeLabel } from '../../lib/format.js';

const addr = (a) => (a ? `${a.street}, ${a.number}${a.complement ? ` (${a.complement})` : ''} — ${a.district}, ${a.city}-${a.state}` : 'Sem endereço (retirada na loja)');

export default function Customers() {
  const { toast } = useStore();
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const list = useAdminData(() => adminApi.customers({ q: q || undefined }), [q]);
  const [ret, setRet] = useState(false);
  const [busy, setBusy] = useState(false);
  const applyRetention = async () => {
    setBusy(true);
    try { const r = await adminApi.applyRetention(); toast(`${r.anonymized} cadastro(s) anonimizado(s) — sem compras há mais de ${r.months} meses`); setRet(false); list.reload(); }
    catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="Clientes" subtitle="Dados pessoais visíveis apenas para a equipe com login"
        actions={user.role === 'admin' && <button className="btn-ghost btn-sm" onClick={() => setRet(true)}><Timer className="size-4" />Aplicar retenção (LGPD)</button>} />
      <label className="relative mb-4 block"><Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" /><span className="sr-only">Buscar</span>
        <input className="input pl-11" placeholder="Buscar por nome ou telefone" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {list.error && <Alert type="error">{list.error.message}</Alert>}
      {list.loading && !list.data ? <Skeleton className="h-64" /> : !list.data?.length ? <EmptyState icon={Users} title="Nenhuma cliente encontrada" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-petal/60 text-xs uppercase tracking-wide text-muted"><tr>{['Cliente', 'Endereço', '1º pedido', 'Pedidos', 'Total comprado'].map((h) => <th key={h} className="px-4 py-3 font-extrabold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {list.data.map((c) => (
                <tr key={c.id} className="hover:bg-petal/30">
                  <td className="px-4 py-3"><Link to={`/admin/clientes/${c.id}`} className="font-bold text-brand hover:underline">{c.name}</Link><span className="block text-xs text-muted">{c.anonymized_at ? 'dados removidos' : fmtPhone(c.phone)}</span></td>
                  <td className="max-w-60 px-4 py-3 text-xs">{c.address ? `${c.address.city}-${c.address.state}` : '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3">{c.first_order ? fmtDate(c.first_order) : '—'}</td>
                  <td className="px-4 py-3">{c.orders}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-bold">{brl(c.spent_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmModal open={ret} onClose={() => setRet(false)} onConfirm={applyRetention} busy={busy} confirmLabel="Anonimizar"
        title="Aplicar regra de retenção?" message="Clientes sem pedidos há mais tempo que o prazo definido em Configurações terão nome, telefone e endereço apagados. O histórico de vendas continua (anônimo). Não dá para desfazer." />
    </>
  );
}

export function CustomerDetail() {
  const { id } = useParams();
  const { toast } = useStore();
  const { user } = useAuth();
  const { data: c, error, reload } = useAdminData(() => adminApi.customer(id), [id]);
  const [del, setDel] = useState(false);
  const [busy, setBusy] = useState(false);
  if (error) return <Alert type="error">{error.message}</Alert>;
  if (!c) return <Skeleton className="h-80" />;
  const valid = c.orders.filter((o) => !['novo', 'cancelado'].includes(o.status));
  const spent = valid.reduce((s, o) => s + o.total_cents, 0);
  const first = c.orders.at(-1)?.created_at;
  const anonymize = async () => {
    setBusy(true);
    try { await adminApi.anonymizeCustomer(c.id); toast('Dados pessoais apagados'); setDel(false); reload(); } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <>
      <Link to="/admin/clientes" className="mb-2 inline-flex min-h-10 items-center gap-1 text-sm font-bold text-muted hover:text-brand"><ArrowLeft className="size-4" />Clientes</Link>
      <PageHeader title={c.name} subtitle={c.anonymized_at ? `Dados removidos em ${fmtDate(c.anonymized_at)}` : `Cliente desde ${fmtDate(c.created_at)}`} />
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-5 text-sm lg:col-span-2">
          <h2 className="mb-2 text-lg">Dados</h2>
          {c.anonymized_at ? <p className="text-muted">Os dados pessoais desta cliente foram apagados (LGPD).</p> : (
            <>
              <p><b>Telefone:</b> {fmtPhone(c.phone)}</p>
              <p className="mt-1"><b>Endereço:</b> {addr(c.address)}{c.address?.cep ? ` · CEP ${c.address.cep}` : ''}</p>
              <p className="mt-1 flex items-center gap-1.5 text-muted"><ShieldCheck className="size-4 text-mint-dark" />Aceitou a política de privacidade em {c.consent_at ? fmtDateTime(c.consent_at) : '—'}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a className="btn btn-sm bg-[#25D366] text-white" target="_blank" rel="noreferrer" href={whatsappLink(`55${c.phone}`, `Olá, ${c.name.split(' ')[0]}! Aqui é da Diva Baby.`)}><MessageCircle className="size-4" />WhatsApp</a>
                {user.role === 'admin' && <button className="btn btn-sm text-rose-600 hover:bg-rose-50" onClick={() => setDel(true)}><ShieldAlert className="size-4" />Apagar dados pessoais</button>}
              </div>
            </>
          )}
        </section>
        <section className="card grid grid-cols-3 gap-2 p-5 text-center lg:grid-cols-1 lg:text-left">
          <div><span className="text-xs font-bold text-muted">Pedidos</span><b className="block font-display text-2xl">{c.orders.length}</b></div>
          <div><span className="text-xs font-bold text-muted">Total comprado</span><b className="block font-display text-2xl">{brl(spent)}</b></div>
          <div><span className="text-xs font-bold text-muted">1º pedido</span><b className="block font-display text-2xl">{first ? fmtDate(first) : '—'}</b></div>
        </section>
      </div>
      <section className="card mt-4 p-5">
        <h2 className="mb-3 text-lg">Histórico de compras</h2>
        {!c.orders.length ? <p className="text-sm text-muted">Nenhum pedido.</p> : (
          <ul className="divide-y divide-line">
            {c.orders.map((o) => (
              <li key={o.id}>
                <Link to={`/admin/pedidos/${o.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 hover:text-brand">
                  <b className="w-20">{o.code}</b><span className="text-xs text-muted">{fmtDateTime(o.created_at)}</span><StatusBadge status={o.status} />
                  <b className="ml-auto">{brl(o.total_cents)}</b>
                  <span className="w-full text-sm text-muted">{(o.items || []).map((i) => `${i.quantity}× ${i.name} (${sizeLabel(i.size)}, ${i.color})`).join(' · ')}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <ConfirmModal open={del} onClose={() => setDel(false)} onConfirm={anonymize} busy={busy} danger confirmLabel="Apagar dados"
        title="Apagar dados pessoais?" message="Nome, telefone e endereço serão removidos (LGPD). Os pedidos continuam no histórico de vendas, sem identificação. Não dá para desfazer." />
    </>
  );
}
