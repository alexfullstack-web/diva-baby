import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAdminData, StatusPill } from './AdminApp.jsx';
import { brl, fmtDate, fmtPhone, STATUS_LABEL, DELIVERY_LABEL } from '../lib/format.js';

export default function Orders() {
  const [sp, setSp] = useSearchParams();
  const status = sp.get('status') || '';
  const [q, setQ] = useState('');
  const qs = new URLSearchParams();
  if (status) qs.set('status', status);
  if (q) qs.set('q', q);
  const { data, error } = useAdminData(`/admin/orders?${qs}`);
  const counts = data?.counts || {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div className="adm-page">
      <h1>Pedidos</h1>
      <div className="tabs">
        <button className={!status ? 'on' : ''} onClick={() => setSp({})}>Todos <small>{total}</small></button>
        {Object.entries(STATUS_LABEL).map(([k, label]) => (
          <button key={k} className={status === k ? 'on' : ''} onClick={() => setSp({ status: k })}>
            {label} <small>{counts[k] || 0}</small>
          </button>
        ))}
      </div>
      <input className="adm-search" placeholder="Buscar por nº do pedido, nome ou telefone" value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <p className="alert">{error}</p>}
      {!data ? <div className="skeleton" style={{ height: 200 }} /> : data.orders.length === 0 ? (
        <p className="muted">Nenhum pedido encontrado.</p>
      ) : (
        <div className="table-card">
          <table className="adm-table">
            <thead>
              <tr><th>Pedido</th><th>Cliente</th><th>Data</th><th>Itens</th><th>Entrega</th><th>Total</th><th>Status</th></tr>
            </thead>
            <tbody>
              {data.orders.map((o) => (
                <tr key={o.id}>
                  <td data-label="Pedido"><Link to={`/admin/pedidos/${o.id}`}><b>{o.code}</b></Link></td>
                  <td data-label="Cliente">{o.customer}<br /><small className="muted">{fmtPhone(o.phone)}</small></td>
                  <td data-label="Data">{fmtDate(o.created_at)}</td>
                  <td data-label="Itens">{o.items}</td>
                  <td data-label="Entrega">{DELIVERY_LABEL[o.delivery_method]}</td>
                  <td data-label="Total"><b>{brl(o.total_cents)}</b></td>
                  <td data-label="Status"><StatusPill status={o.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
