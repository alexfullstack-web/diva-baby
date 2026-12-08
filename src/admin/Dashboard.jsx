import { Link } from 'react-router-dom';
import { useAdminData, StatusPill } from './AdminApp.jsx';
import { brl, fmtDate } from '../lib/format.js';

export default function Dashboard() {
  const { data, error } = useAdminData('/admin/dashboard');
  if (error) return <p className="alert">{error}</p>;
  if (!data) return <div className="skeleton" style={{ height: 300 }} />;
  const max = Math.max(1, ...data.days.map((d) => d.cents));

  return (
    <div className="adm-page">
      <h1>Olá! 👋</h1>
      {data.today.pending > 0 && (
        <Link to="/admin/pedidos?status=novo" className="adm-alert">
          🔔 Você tem <b>{data.today.pending}</b> pedido(s) novo(s) hoje aguardando confirmação.
        </Link>
      )}

      <div className="kpis">
        <div className="kpi"><span>Pedidos hoje</span><b>{data.today.orders}</b></div>
        <div className="kpi"><span>Vendido hoje</span><b>{brl(data.today.soldCents)}</b></div>
        <div className="kpi"><span>Pedidos no mês</span><b>{data.month.orders}</b></div>
        <div className="kpi"><span>Vendido no mês</span><b>{brl(data.month.soldCents)}</b></div>
      </div>

      <div className="adm-card">
        <h2>Vendas confirmadas — últimos 14 dias</h2>
        <div className="bars" role="img" aria-label="Gráfico de vendas por dia">
          {data.days.map((d) => (
            <div key={d.date} className="bar" title={`${d.date.split('-').reverse().slice(0, 2).join('/')}: ${brl(d.cents)}`}>
              <i style={{ height: `${(d.cents / max) * 100}%` }} />
              <small>{d.date.slice(8)}</small>
            </div>
          ))}
        </div>
      </div>

      <div className="adm-cols">
        <div className="adm-card">
          <h2>Mais vendidos no mês</h2>
          {data.topProducts.length === 0 ? <p className="muted">Sem vendas confirmadas neste mês.</p> : (
            <ol className="rank">
              {data.topProducts.map((p) => (
                <li key={p.product_id}><span>{p.product_name}</span><b>{p.qty} un · {brl(p.cents)}</b></li>
              ))}
            </ol>
          )}
        </div>

        <div className="adm-card">
          <div className="card-head">
            <h2>Estoque baixo</h2>
            <Link to="/admin/estoque?baixo=1">Ver tudo</Link>
          </div>
          <p className="muted small">Itens com {data.lowStockThreshold} unidade(s) ou menos</p>
          {data.lowStock.length === 0 ? <p>Tudo certo por aqui ✨</p> : (
            <ul className="low-list">
              {data.lowStock.slice(0, 8).map((s) => (
                <li key={`${s.product_id}${s.size}${s.color}`}>
                  <Link to={`/admin/produtos/${s.product_id}`}>{s.name}</Link>
                  <span className="muted">Tam. {s.size} · {s.color}</span>
                  <b className={s.qty === 0 ? 'zero' : 'low'}>{s.qty === 0 ? 'Esgotado' : `${s.qty} un`}</b>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="adm-card">
        <div className="card-head">
          <h2>Pedidos recentes</h2>
          <Link to="/admin/pedidos">Ver todos</Link>
        </div>
        <ul className="order-list">
          {data.recentOrders.map((o) => (
            <li key={o.id}>
              <Link to={`/admin/pedidos/${o.id}`}>
                <b>{o.code}</b> <span>{o.customer}</span>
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
