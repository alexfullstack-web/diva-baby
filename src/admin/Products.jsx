import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAdminData } from './AdminApp.jsx';
import ProductImage from '../components/ProductImage.jsx';
import { brl } from '../lib/format.js';

export default function Products() {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const qs = new URLSearchParams();
  if (q) qs.set('q', q);
  if (cat) qs.set('category', cat);
  const { data, error, setData } = useAdminData(`/admin/products?${qs}`);
  const { data: cats } = useAdminData('/admin/categories');

  const toggle = async (p) => {
    const active = !p.isActive;
    setData(data.map((x) => (x.id === p.id ? { ...x, isActive: active } : x)));
    try {
      await api(`/admin/products/${p.id}/active`, { method: 'PATCH', body: { active } });
    } catch (e) {
      alert(e.message);
      setData(data);
    }
  };

  return (
    <div className="adm-page">
      <div className="page-head">
        <h1>Produtos</h1>
        <Link to="/admin/produtos/novo" className="btn btn-sm">+ Novo produto</Link>
      </div>
      <p className="sample-note">🧪 Os produtos e preços abaixo são <b>de exemplo</b> (marcados com “exemplo”). Edite ou desative-os ao cadastrar os produtos reais.</p>
      <div className="filters-row">
        <input className="adm-search" placeholder="Buscar produto" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Todas as categorias</option>
          {cats?.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
        </select>
      </div>
      {error && <p className="alert">{error}</p>}
      {!data ? <div className="skeleton" style={{ height: 200 }} /> : (
        <ul className="prod-list">
          {data.map((p) => (
            <li key={p.id} className={p.isActive ? '' : 'inactive'}>
              <Link to={`/admin/produtos/${p.id}`} className="prod-thumb"><ProductImage product={p} /></Link>
              <div className="prod-info">
                <Link to={`/admin/produtos/${p.id}`}><b>{p.name}</b></Link>
                <span className="muted small">
                  {p.categoryName}
                  {p.isSample && <span className="mini-tag">exemplo</span>}
                  {p.isNew && <span className="mini-tag new">novidade</span>}
                </span>
                <span>
                  {p.promoPriceCents != null && <s className="muted small">{brl(p.priceCents)}</s>} <b>{brl(p.finalPriceCents)}</b>
                  {' · '}
                  <span className={p.totalStock === 0 ? 'zero' : p.totalStock <= 5 ? 'low' : ''}>{p.totalStock} em estoque</span>
                  {' · '}{p.sold} vendidos
                </span>
              </div>
              <label className="switch" title={p.isActive ? 'Ativo na loja' : 'Desativado'}>
                <input type="checkbox" checked={p.isActive} onChange={() => toggle(p)} />
                <span />
                <small>{p.isActive ? 'Ativo' : 'Inativo'}</small>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
