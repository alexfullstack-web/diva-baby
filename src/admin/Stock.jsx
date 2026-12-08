import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, clearCache } from '../lib/api.js';
import { useAdminData } from './AdminApp.jsx';

export default function Stock() {
  const [sp, setSp] = useSearchParams();
  const low = sp.get('baixo') === '1';
  const { data, error, setData } = useAdminData(`/admin/stock${low ? '?low=1' : ''}`);
  const [q, setQ] = useState('');
  const [saved, setSaved] = useState('');

  const update = async (row, qty) => {
    qty = Math.max(0, Number(qty) || 0);
    setData({ ...data, rows: data.rows.map((r) => (r === row ? { ...r, qty } : r)) });
    try {
      await api('/admin/stock', { method: 'PATCH', body: { productId: row.product_id, size: row.size, color: row.color, qty } });
      clearCache();
      setSaved(`${row.name} · ${row.size} · ${row.color} → ${qty}`);
    } catch (e) {
      alert(e.message);
    }
  };

  const rows = (data?.rows || []).filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="adm-page">
      <h1>Estoque</h1>
      <p className="muted small">A venda confirmada dá baixa automática. Aqui você ajusta entradas, contagens e correções.</p>
      <div className="tabs">
        <button className={!low ? 'on' : ''} onClick={() => setSp({})}>Todos</button>
        <button className={low ? 'on' : ''} onClick={() => setSp({ baixo: '1' })}>⚠️ Estoque baixo (≤ {data?.threshold ?? '…'})</button>
      </div>
      <input className="adm-search" placeholder="Filtrar por produto" value={q} onChange={(e) => setQ(e.target.value)} />
      {saved && <p className="ok-msg">Salvo: {saved}</p>}
      {error && <p className="alert">{error}</p>}
      {!data ? <div className="skeleton" style={{ height: 200 }} /> : (
        <div className="table-card">
          <table className="adm-table stock-table">
            <thead><tr><th>Produto</th><th>Tam.</th><th>Cor</th><th>Qtd.</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.product_id}|${r.size}|${r.color}`} className={r.is_active ? '' : 'inactive'}>
                  <td data-label="Produto"><Link to={`/admin/produtos/${r.product_id}`}>{r.name}</Link><br /><small className="muted">{r.category}</small></td>
                  <td data-label="Tam.">{r.size}</td>
                  <td data-label="Cor">{r.color}</td>
                  <td data-label="Qtd.">
                    <div className="qty-edit">
                      <button onClick={() => update(r, r.qty - 1)} disabled={r.qty <= 0} aria-label="Menos">−</button>
                      <span className={r.qty === 0 ? 'zero' : r.qty <= data.threshold ? 'low' : ''}>{r.qty}</span>
                      <button onClick={() => update(r, r.qty + 1)} aria-label="Mais">+</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="muted" style={{ padding: 16 }}>Nada por aqui ✨</p>}
        </div>
      )}
    </div>
  );
}
