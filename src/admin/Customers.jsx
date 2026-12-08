import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAdminData, StatusPill } from './AdminApp.jsx';
import { brl, fmtDate, fmtPhone, whatsappUrl } from '../lib/format.js';
import { IconWhats } from '../components/Icons.jsx';

export default function Customers() {
  const [q, setQ] = useState('');
  const { data, error } = useAdminData(`/admin/customers${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  return (
    <div className="adm-page">
      <h1>Clientes</h1>
      <input className="adm-search" placeholder="Buscar por nome ou telefone" value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <p className="alert">{error}</p>}
      {!data ? <div className="skeleton" style={{ height: 200 }} /> : (
        <div className="table-card">
          <table className="adm-table">
            <thead><tr><th>Cliente</th><th>Cidade</th><th>Pedidos</th><th>Total comprado</th><th>Último pedido</th></tr></thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.id}>
                  <td data-label="Cliente"><Link to={`/admin/clientes/${c.id}`}><b>{c.name}</b></Link><br /><small className="muted">{c.anonymized ? '—' : fmtPhone(c.phone)}</small></td>
                  <td data-label="Cidade">{c.city || 'Retirada'}</td>
                  <td data-label="Pedidos">{c.orders}</td>
                  <td data-label="Total">{brl(c.spent_cents)}</td>
                  <td data-label="Último">{c.last_order ? fmtDate(c.last_order, false) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function CustomerDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data: c, error, reload } = useAdminData(`/admin/customers/${id}`);
  if (error) return <p className="alert">{error}</p>;
  if (!c) return <div className="skeleton" style={{ height: 200 }} />;

  const anonymize = async () => {
    if (!confirm('Apagar os dados pessoais desta cliente (LGPD)? O histórico de vendas fica, mas sem nome, telefone e endereço. Não dá para desfazer.')) return;
    await api(`/admin/customers/${c.id}/anonymize`, { method: 'POST' });
    reload();
  };
  const spent = c.orders.filter((o) => !['novo', 'cancelado'].includes(o.status)).reduce((s, o) => s + o.total_cents, 0);

  return (
    <div className="adm-page">
      <button className="back btn-link" onClick={() => nav(-1)}>← Voltar</button>
      <h1>{c.name}</h1>
      <div className="adm-cols">
        <div className="adm-card">
          <h2>Contato</h2>
          {c.anonymized ? <p className="muted">Dados pessoais removidos a pedido da cliente.</p> : (
            <>
              <p>{fmtPhone(c.phone)}{c.email && <><br />{c.email}</>}</p>
              {c.address && <p>{c.address.street}, {c.address.number} — {c.address.district}<br />{c.address.city}-{c.address.state} · CEP {c.address.cep}</p>}
              <p className="muted small">Consentimento LGPD: {c.consent_at ? fmtDate(c.consent_at) : '—'}</p>
              <a className="btn btn-wa btn-sm" target="_blank" rel="noreferrer" href={whatsappUrl(`55${c.phone}`, `Olá, ${c.name.split(' ')[0]}! Aqui é da Diva Baby 💗`)}>
                <IconWhats width={18} height={18} /> WhatsApp
              </a>
            </>
          )}
        </div>
        <div className="adm-card">
          <h2>Resumo</h2>
          <p><b>{c.orders.length}</b> pedido(s) · <b>{brl(spent)}</b> em compras confirmadas</p>
          <p className="muted small">Cliente desde {fmtDate(c.created_at, false)}</p>
          {!c.anonymized && <button className="btn-link danger" onClick={anonymize}>Apagar dados pessoais (LGPD)</button>}
        </div>
      </div>
      <div className="adm-card">
        <h2>Histórico de pedidos</h2>
        <ul className="order-list">
          {c.orders.map((o) => (
            <li key={o.id}>
              <Link to={`/admin/pedidos/${o.id}`}>
                <b>{o.code}</b>
                <span className="small">{(o.items || []).map((i) => `${i.qty}× ${i.name} (${i.size}, ${i.color})`).join(' · ')}</span>
                <small className="muted">{fmtDate(o.created_at)}</small>
                <StatusPill status={o.status} />
                <strong>{brl(o.total_cents)}</strong>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
