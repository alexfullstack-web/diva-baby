import { Link } from 'react-router-dom';
import { ShoppingBag, CalendarDays, Wallet, TrendingUp, Clock, Shirt, Users, AlertTriangle, ArrowRight, Trophy } from 'lucide-react';
import { adminApi } from '../../services/api.js';
import { useAdminData, PageHeader } from '../AdminApp.jsx';
import { Skeleton, StatusBadge, Alert, cx } from '../../components/ui.jsx';
import { brl, fmtDateTime, sizeLabel, STATUS } from '../../lib/format.js';

const STATUS_COLORS = { novo: '#F2B84B', confirmado: '#5AA9E6', separando: '#9B7BE0', enviado: '#6C7BE0', entregue: '#5E9E8A', cancelado: '#E07A85' };

function Kpi({ icon: Icon, label, value, tone = 'bg-petal text-brand', to }) {
  const C = to ? Link : 'div';
  return (
    <C to={to} className="card flex items-center gap-3 p-4 transition hover:-translate-y-0.5">
      <span className={cx('grid size-11 shrink-0 place-items-center rounded-2xl', tone)}><Icon className="size-5" /></span>
      <span className="min-w-0"><span className="block text-xs font-bold text-muted">{label}</span><b className="block truncate font-display text-xl sm:text-2xl">{value}</b></span>
    </C>
  );
}

function SalesChart({ days }) {
  const max = Math.max(1, ...days.map((d) => d.cents));
  const total = days.reduce((s, d) => s + d.cents, 0);
  return (
    <div className="card p-5">
      <div className="flex items-baseline justify-between"><h2 className="text-lg">Vendas confirmadas · 14 dias</h2><b className="text-brand">{brl(total)}</b></div>
      <div className="mt-4 flex h-44 items-end gap-1.5" role="img" aria-label={`Gráfico de vendas dos últimos 14 dias, total ${brl(total)}`}>
        {days.map((d) => (
          <div key={d.label} className="group relative flex h-full flex-1 flex-col justify-end">
            <div className="w-full rounded-t-lg bg-gradient-to-t from-rose to-brand transition group-hover:brightness-110" style={{ height: `${Math.max(2, (d.cents / max) * 100)}%`, opacity: d.cents ? 1 : 0.25 }} />
            <span className="pointer-events-none absolute -top-8 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-xs text-white group-hover:block">{d.label}: {brl(d.cents)}</span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1.5">{days.map((d, i) => <span key={d.label} className="flex-1 text-center text-[10px] text-muted">{i % 2 ? '' : d.label.slice(0, 2)}</span>)}</div>
    </div>
  );
}

function StatusDonut({ byStatus }) {
  const entries = Object.keys(STATUS).map((k) => [k, byStatus[k] || 0]);
  const total = entries.reduce((s, [, n]) => s + n, 0) || 1;
  let acc = 0;
  const stops = entries.map(([k, n]) => { const a = acc; acc += (n / total) * 100; return `${STATUS_COLORS[k]} ${a}% ${acc}%`; }).join(', ');
  return (
    <div className="card p-5">
      <h2 className="text-lg">Pedidos por status</h2>
      <div className="mt-4 flex items-center gap-5">
        <div className="relative size-32 shrink-0 rounded-full" style={{ background: `conic-gradient(${stops})` }} role="img" aria-label="Gráfico de pedidos por status">
          <div className="absolute inset-4 grid place-items-center rounded-full bg-white text-center"><b className="font-display text-2xl">{total}</b></div>
        </div>
        <ul className="grid flex-1 gap-1.5 text-sm">
          {entries.map(([k, n]) => (
            <li key={k} className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: STATUS_COLORS[k] }} />{STATUS[k].label}<b className="ml-auto">{n}</b></li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { data, error, loading } = useAdminData(() => adminApi.dashboard(), []);
  if (error) return <Alert type="error">{error.message}</Alert>;
  if (loading) return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-20" />)}</div>;
  const k = data.kpis;
  return (
    <>
      <PageHeader title="Dashboard" subtitle="Resumo da loja" />
      {k.pending > 0 && (
        <Link to="/admin/pedidos?status=novo" className="mb-4 flex items-center gap-3 rounded-2xl bg-amber-50 p-4 font-bold text-amber-900 ring-1 ring-amber-200">
          <Clock className="size-5" />{k.pending} {k.pending === 1 ? 'pedido aguardando' : 'pedidos aguardando'} confirmação<ArrowRight className="ml-auto size-5" />
        </Link>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={ShoppingBag} label="Pedidos hoje" value={k.orders_today} to="/admin/pedidos" />
        <Kpi icon={CalendarDays} label="Pedidos no mês" value={k.orders_month} tone="bg-lilac/40 text-violet-700" />
        <Kpi icon={Wallet} label="Vendido no mês" value={brl(k.sold_month)} tone="bg-mint/40 text-mint-dark" />
        <Kpi icon={TrendingUp} label="Total vendido" value={brl(k.sold_total)} tone="bg-gold/20 text-amber-700" />
        <Kpi icon={Clock} label="Aguardando confirmação" value={k.pending} tone="bg-amber-100 text-amber-700" to="/admin/pedidos?status=novo" />
        <Kpi icon={Shirt} label="Produtos ativos" value={`${k.products_active} / ${k.products_total}`} to="/admin/produtos" />
        <Kpi icon={Users} label="Clientes" value={k.customers} tone="bg-sky-100 text-sky-700" to="/admin/clientes" />
        <Kpi icon={AlertTriangle} label="Variações com estoque baixo" value={k.low_stock} tone="bg-rose-100 text-rose-700" to="/admin/estoque?filtro=baixo" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <SalesChart days={data.days} />
        <StatusDonut byStatus={data.byStatus} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-3 flex items-center gap-2 text-lg"><Trophy className="size-5 text-gold" />Produtos mais vendidos</h2>
          {!data.topProducts.length ? <p className="text-sm text-muted">Sem vendas confirmadas ainda.</p> : (
            <ol className="space-y-3">
              {data.topProducts.map((p, i) => {
                const pct = (p.qty / data.topProducts[0].qty) * 100;
                return (
                  <li key={p.product_id ?? i}>
                    <div className="flex justify-between gap-2 text-sm"><span className="font-bold">{i + 1}. {p.name}</span><span className="whitespace-nowrap text-muted">{p.qty} un · {brl(p.cents)}</span></div>
                    <div className="mt-1 h-2 rounded-full bg-petal"><div className="h-2 rounded-full bg-mint-dark" style={{ width: `${pct}%` }} /></div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between"><h2 className="flex items-center gap-2 text-lg"><AlertTriangle className="size-5 text-amber-600" />Estoque baixo</h2><Link to="/admin/estoque?filtro=baixo" className="text-sm font-bold text-brand">Ver estoque</Link></div>
          <p className="mb-2 text-xs text-muted">Variações com {data.lowStockThreshold} unidade(s) ou menos</p>
          {!data.lowStock.length ? <p className="text-sm">Tudo abastecido ✨</p> : (
            <ul className="divide-y divide-line text-sm">
              {data.lowStock.slice(0, 7).map((s) => (
                <li key={`${s.product_id}${s.size}${s.color}`} className="flex items-center justify-between gap-2 py-2">
                  <span><Link className="font-bold hover:text-brand" to={`/admin/produtos/${s.product_id}`}>{s.name}</Link><br /><span className="text-muted">Tam. {sizeLabel(s.size)} · {s.color}</span></span>
                  <span className={cx('rounded-full px-2 py-0.5 text-xs font-bold', s.quantity ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700')}>{s.quantity ? `${s.quantity} un` : 'Esgotado'}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card mt-4 p-5">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-lg">Últimos pedidos</h2><Link to="/admin/pedidos" className="text-sm font-bold text-brand">Ver todos</Link></div>
        <ul className="divide-y divide-line">
          {data.latestOrders.map((o) => (
            <li key={o.id}>
              <Link to={`/admin/pedidos/${o.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 hover:text-brand">
                <b className="w-20">{o.code}</b><span className="min-w-0 flex-1 truncate">{o.customer}</span>
                <span className="text-xs text-muted">{fmtDateTime(o.created_at)}</span><StatusBadge status={o.status} /><b className="w-24 text-right">{brl(o.total_cents)}</b>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
