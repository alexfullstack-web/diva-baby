import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, clearCache } from '../lib/api.js';
import { useAdminData } from './AdminApp.jsx';
import { Placeholder } from '../components/ProductImage.jsx';

const PRESETS = {
  roupa: ['1', '2', '4', '6', '8', '10', '12'],
  calcado: ['18', '19', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29', '30', '31', '32', '33'],
  acessorio: ['U'],
};
const EMPTY = {
  name: '', description: '', categoryId: '', gender: 'menina', price: '', promo: '',
  images: [], colors: [{ name: 'Rosa', hex: '#f6b3c8' }], sizes: [], isActive: true, isNew: true, stock: {},
};
const toReais = (c) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));
const toCents = (s) => {
  const n = Number(String(s).replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) && String(s).trim() !== '' ? Math.round(n * 100) : null;
};

export default function ProductForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data: cats } = useAdminData('/admin/categories');
  const [f, setF] = useState(id ? null : EMPTY);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [newSize, setNewSize] = useState('');
  const [imgUrl, setImgUrl] = useState('');

  useEffect(() => {
    if (!id) return;
    api(`/admin/products/${id}`).then((p) => {
      const stock = {};
      p.stock.forEach((s) => (stock[`${s.size}|${s.color}`] = s.qty));
      setF({
        name: p.name, description: p.description, categoryId: p.categoryId, gender: p.gender,
        price: toReais(p.priceCents), promo: toReais(p.promoPriceCents), images: p.images,
        colors: p.colors, sizes: p.sizes, isActive: p.isActive, isNew: p.isNew, stock, slug: p.slug, isSample: p.isSample,
      });
    }).catch((e) => setErr(e.message));
  }, [id]);

  if (!f) return err ? <p className="alert">{err}</p> : <div className="skeleton" style={{ height: 300 }} />;
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const cat = cats?.find((c) => c.id === Number(f.categoryId));

  const setCategory = (cid) => {
    const c = cats.find((x) => x.id === Number(cid));
    setF((s) => ({ ...s, categoryId: Number(cid), sizes: s.sizes.length ? s.sizes : PRESETS[c?.kind] || [] }));
  };
  const toggleSize = (sz) => set('sizes', f.sizes.includes(sz) ? f.sizes.filter((x) => x !== sz) : sortSizes([...f.sizes, sz]));
  const sortSizes = (arr) => [...arr].sort((a, b) => (Number(a) || 999) - (Number(b) || 999));
  const setColor = (i, k, v) => setF((s) => {
    const colors = s.colors.map((c, j) => (j === i ? { ...c, [k]: v } : c));
    if (k !== 'name') return { ...s, colors };
    // renomear a cor leva junto o estoque já digitado
    const old = s.colors[i].name;
    const stock = {};
    Object.entries(s.stock).forEach(([key, q]) => {
      const [sz, cl] = key.split('|');
      stock[cl === old ? `${sz}|${v}` : key] = q;
    });
    return { ...s, colors, stock };
  });
  const setQty = (size, color, v) => set('stock', { ...f.stock, [`${size}|${color}`]: Math.max(0, Number(v) || 0) });

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) return setErr('Imagem acima de 3 MB. Reduza o tamanho e tente de novo.');
    const dataUrl = await new Promise((res) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.readAsDataURL(file);
    });
    try {
      const { url } = await api('/admin/upload', { method: 'POST', body: { dataUrl } });
      set('images', [...f.images, url]);
    } catch (er) {
      setErr(er.message);
    }
    e.target.value = '';
  };

  const save = async (e) => {
    e.preventDefault();
    setErr('');
    const body = {
      name: f.name, description: f.description, categoryId: Number(f.categoryId), gender: f.gender,
      priceCents: toCents(f.price), promoPriceCents: toCents(f.promo), images: f.images,
      colors: f.colors.filter((c) => c.name.trim()), sizes: f.sizes, isActive: f.isActive, isNew: f.isNew,
      stock: f.sizes.flatMap((s) => f.colors.map((c) => ({ size: s, color: c.name, qty: f.stock[`${s}|${c.name}`] || 0 }))),
    };
    if (!body.categoryId) return setErr('Escolha a categoria.');
    if (body.priceCents == null) return setErr('Informe o preço.');
    setSaving(true);
    try {
      const p = await api(id ? `/admin/products/${id}` : '/admin/products', { method: id ? 'PUT' : 'POST', body });
      clearCache();
      nav(`/admin/produtos/${p.id}`, { replace: true });
      if (id) setErr('');
      alert('Produto salvo! ✓');
    } catch (er) {
      setErr(er.message);
    } finally {
      setSaving(false);
    }
  };

  const total = Object.entries(f.stock).filter(([k]) => {
    const [s, c] = k.split('|');
    return f.sizes.includes(s) && f.colors.some((x) => x.name === c);
  }).reduce((a, [, v]) => a + v, 0);

  return (
    <form className="adm-page" onSubmit={save}>
      <Link to="/admin/produtos" className="back">← Produtos</Link>
      <div className="page-head">
        <h1>{id ? 'Editar produto' : 'Novo produto'}</h1>
        {f.slug && <a href={`/produto/${f.slug}`} target="_blank" rel="noreferrer" className="btn-link">Ver na loja ↗</a>}
      </div>
      {f.isSample && <p className="sample-note">🧪 Produto de exemplo. Troque nome, fotos, preço e estoque pelos dados reais.</p>}

      <div className="adm-card">
        <h2>Informações</h2>
        <label className="field"><span>Nome *</span><input value={f.name} onChange={(e) => set('name', e.target.value)} required maxLength={100} /></label>
        <label className="field"><span>Descrição</span><textarea rows={3} value={f.description} onChange={(e) => set('description', e.target.value)} maxLength={2000} /></label>
        <div className="row-3">
          <label className="field"><span>Categoria *</span>
            <select value={f.categoryId} onChange={(e) => setCategory(e.target.value)} required>
              <option value="">Escolha…</option>
              {cats?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="field"><span>Para</span>
            <select value={f.gender} onChange={(e) => set('gender', e.target.value)}>
              <option value="menina">Menina</option><option value="menino">Menino</option><option value="unissex">Unissex</option>
            </select>
          </label>
        </div>
        <div className="row-3">
          <label className="field"><span>Preço (R$) *</span><input inputMode="decimal" placeholder="129,90" value={f.price} onChange={(e) => set('price', e.target.value)} required /></label>
          <label className="field"><span>Preço promocional (R$)</span><input inputMode="decimal" placeholder="opcional" value={f.promo} onChange={(e) => set('promo', e.target.value)} /></label>
        </div>
        <div className="checks">
          <label><input type="checkbox" checked={f.isActive} onChange={(e) => set('isActive', e.target.checked)} /> Ativo na loja</label>
          <label><input type="checkbox" checked={f.isNew} onChange={(e) => set('isNew', e.target.checked)} /> Mostrar em “Novidades”</label>
        </div>
      </div>

      <div className="adm-card">
        <h2>Fotos</h2>
        <p className="muted small">A primeira foto é a capa. Use fotos quadradas (ex.: 1080×1080), até 3 MB.</p>
        <div className="img-grid">
          {f.images.map((url, i) => (
            <div key={url + i} className="img-item">
              <img src={url} alt="" />
              <div>
                {i > 0 && <button type="button" onClick={() => { const a = [...f.images]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; set('images', a); }}>←</button>}
                <button type="button" onClick={() => set('images', f.images.filter((_, j) => j !== i))}>✕</button>
              </div>
            </div>
          ))}
          {f.images.length === 0 && (
            <div className="img-item ph-item"><Placeholder category={cat?.slug} color={f.colors[0]?.hex} /><small>Sem foto: mostra ilustração</small></div>
          )}
          <label className="img-add">+ Enviar foto<input type="file" accept="image/png,image/jpeg,image/webp" onChange={upload} hidden /></label>
        </div>
        <div className="inline-add">
          <input placeholder="ou cole o link de uma imagem (https://…)" value={imgUrl} onChange={(e) => setImgUrl(e.target.value)} />
          <button type="button" className="btn btn-sm btn-outline" onClick={() => { if (/^https?:\/\//.test(imgUrl)) { set('images', [...f.images, imgUrl]); setImgUrl(''); } }}>Adicionar</button>
        </div>
      </div>

      <div className="adm-card">
        <h2>Cores</h2>
        {f.colors.map((c, i) => (
          <div key={i} className="color-row">
            <input type="color" value={c.hex} onChange={(e) => setColor(i, 'hex', e.target.value)} aria-label="Cor" />
            <input value={c.name} onChange={(e) => setColor(i, 'name', e.target.value)} placeholder="Nome da cor" maxLength={40} />
            {f.colors.length > 1 && <button type="button" className="icon-x" onClick={() => set('colors', f.colors.filter((_, j) => j !== i))} aria-label="Remover cor">✕</button>}
          </div>
        ))}
        <button type="button" className="btn-link" onClick={() => set('colors', [...f.colors, { name: '', hex: '#cdb8e8' }])}>+ Adicionar cor</button>
      </div>

      <div className="adm-card">
        <h2>Tamanhos</h2>
        <div className="chips">
          {[...new Set([...(PRESETS[cat?.kind] || PRESETS.roupa), ...f.sizes])].map((s) => (
            <button type="button" key={s} className={`chip chip-size ${f.sizes.includes(s) ? 'on' : ''}`} onClick={() => toggleSize(s)}>{s === 'U' ? 'Único' : s}</button>
          ))}
        </div>
        <div className="inline-add">
          <input placeholder="Outro tamanho (ex.: RN, P, 14)" value={newSize} onChange={(e) => setNewSize(e.target.value.slice(0, 10))} />
          <button type="button" className="btn btn-sm btn-outline" onClick={() => { if (newSize.trim() && !f.sizes.includes(newSize.trim())) { toggleSize(newSize.trim()); setNewSize(''); } }}>Adicionar</button>
        </div>
      </div>

      <div className="adm-card">
        <h2>Estoque por tamanho e cor <small className="muted">· total {total}</small></h2>
        {f.sizes.length === 0 ? <p className="muted">Escolha os tamanhos acima.</p> : (
          <div className="table-wrap">
            <table className="stock-grid">
              <thead><tr><th>Tam.</th>{f.colors.map((c) => <th key={c.name}><span className="swatch" style={{ background: c.hex }} /> {c.name || '—'}</th>)}</tr></thead>
              <tbody>
                {f.sizes.map((s) => (
                  <tr key={s}>
                    <th>{s === 'U' ? 'Único' : s}</th>
                    {f.colors.map((c) => {
                      const v = f.stock[`${s}|${c.name}`] || 0;
                      return (
                        <td key={c.name}>
                          <input type="number" min="0" max="9999" inputMode="numeric" className={v === 0 ? 'zero' : v <= 2 ? 'low' : ''}
                            value={v} onChange={(e) => setQty(s, c.name, e.target.value)} aria-label={`Estoque tamanho ${s} cor ${c.name}`} />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {err && <p className="alert">{err}</p>}
      <div className="save-bar">
        <button className="btn" disabled={saving}>{saving ? 'Salvando…' : 'Salvar produto'}</button>
      </div>
    </form>
  );
}
