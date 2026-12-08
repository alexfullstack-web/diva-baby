import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, ClipboardList } from 'lucide-react';
import { adminApi } from '../../services/api.js';
import { useAdminData, PageHeader } from '../AdminApp.jsx';
import { StatusBadge, EmptyState, Skeleton, Alert, cx } from '../../components/ui.jsx';
import { brl, fmtDateTime, fmtPhone, PAYMENT, DELIVERY, STATUS } from '../../lib/format.js';

export default function Orders() {
  const [sp, setSp] = useSearchParams();
  const status = sp.get('status') || '';
  const [q, setQ] = useState('');
  const { data, error, loading } = useAdminData(() => adminApi.orders({ status: status || undefined, q: q || undefined }), [status, q]);
  const counts = data?.counts || {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <>
      <PageHeader title="Pedidos" subtitle="Toque em um pedido para ver os detalhes, mudar o status ou imprimir" />
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
        <button onClick={() => setSp({})} className={cx('chip shrink-0', !status && 'chip-on')}>Todos <span className="text-muted">{total}</span></button>
        {Object.entries(STATUS).map(([k, s]) => (
          <button key={k} onClick={() => setSp({ status: k })} className={cx('chip shrink-0', status === k && 'chip-on')}>
            <span className={cx('size-2 rounded-full', s.dot)} />{s.label} <span className="text-muted">{counts[k] || 0}</span>
          </button>
        ))}
      </div>
      <label className="relative mb-4 block"><Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" /><span className="sr-only">Buscar</span>
        <input className="input pl-11" placeholder="Buscar por nº do pedido, nome ou telefone" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {error && <Alert type="error">{error.message}</Alert>}
      {loading && !data ? <Skeleton className="h-64" /> : !data?.orders.length ? <EmptyState icon={ClipboardList} title="Nenhum pedido encontrado" /> : (
        <>
          {/* Celular: cartões */}
          <ul className="space-y-2 md:hidden">
            {data.orders.map((o) => (
              <li key={o.id}>
                <Link to={`/admin/pedidos/${o.id}`} className="card block p-4">
                  <div className="flex items-center justify-between gap-2"><b>{o.code}</b><StatusBadge status={o.status} /></div>
                  <p className="mt-1 font-semibold">{o.customer}</p>
                  <p className="line-clamp-2 text-sm text-muted">{o.products}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-muted">{fmtDateTime(o.created_at)} · {PAYMENT[o.payment_method]} · {DELIVERY[o.delivery_method]}</span>
                    <b className="text-brand">{brl(o.total_cents)}</b>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {/* Computador: tabela */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-petal/60 text-xs uppercase tracking-wide text-muted">
                <tr>{['Pedido', 'Cliente', 'Data', 'Produtos', 'Total', 'Pagamento', 'Entrega', 'Status'].map((h) => <th key={h} className="px-4 py-3 font-extrabold">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.orders.map((o) => (
                  <tr key={o.id} className="hover:bg-petal/30">
                    <td className="px-4 py-3"><Link to={`/admin/pedidos/${o.id}`} className="font-extrabold text-brand hover:underline">{o.code}</Link></td>
                    <td className="px-4 py-3"><b className="block">{o.customer}</b><span className="text-xs text-muted">{fmtPhone(o.phone)}</span></td>
                    <td className="whitespace-nowrap px-4 py-3">{fmtDateTime(o.created_at)}</td>
                    <td className="max-w-64 px-4 py-3"><span className="line-clamp-2">{o.products}</span></td>
                    <td className="whitespace-nowrap px-4 py-3 font-bold">{brl(o.total_cents)}</td>
                    <td className="px-4 py-3">{PAYMENT[o.payment_method]}</td>
                    <td className="px-4 py-3">{DELIVERY[o.delivery_method]}</td>
                    <td className="px-4 py-3"><StatusBadge status={o.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
