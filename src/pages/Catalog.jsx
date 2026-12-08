import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { cached } from '../lib/api.js';
import { useSettings } from '../lib/store.jsx';
import { ProductGrid } from '../components/ProductCard.jsx';

const TAG_TITLE = { novidades: 'Novidades', 'mais-vendidos': 'Mais vendidos', promocao: 'Promoções' };
const PRICE_RANGES = [
  { label: 'Até R$ 50', min: '', max: '50' },
  { label: 'R$ 50 a 100', min: '50', max: '100' },
  { label: 'R$ 100 a 150', min: '100', max: '150' },
  { label: 'Acima de R$ 150', min: '150', max: '' },
];

export default function Catalog({ mode }) {
  const { slug } = useParams();
  const [sp, setSp] = useSearchParams();
  const { categories } = useSettings();
  const [all, setAll] = useState(null); // todos os produtos do contexto (para montar os filtros)
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(false);

  const q = sp.get('q') || '';
  const tag = sp.get('tag') || '';
  const f = {
    size: sp.get('tamanho') || '',
    color: sp.get('cor') || '',
    gender: sp.get('para') || '',
    min: sp.get('min') || '',
    max: sp.get('max') || '',
    sort: sp.get('ordem') || '',
  };
  const category = categories.find((c) => c.slug === slug);

  const baseQs = useMemo(() => {
    const p = new URLSearchParams();
    if (mode === 'category') p.set('category', slug);
    if (mode === 'search') p.set('q', q);
    if (tag) p.set('tag', tag);
    return p;
  }, [mode, slug, q, tag]);

  useEffect(() => {
    setAll(null);
    cached(`/products?${baseQs}`).then(setAll);
  }, [baseQs]);

  useEffect(() => {
    setList(null);
    const p = new URLSearchParams(baseQs);
    Object.entries(f).forEach(([k, v]) => v && p.set(k, v));
    cached(`/products?${p}`).then(setList);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseQs, sp]);

  const options = useMemo(() => {
    const sizes = new Set();
    const colors = new Map();
    (all || []).forEach((p) => {
      p.sizes.forEach((s) => sizes.add(s));
      p.colors.forEach((c) => colors.set(c.name, c.hex));
    });
    const sortedSizes = [...sizes].sort((a, b) => (Number(a) || 999) - (Number(b) || 999));
    return { sizes: sortedSizes, colors: [...colors] };
  }, [all]);

  const set = (k, v) => {
    const n = new URLSearchParams(sp);
    if (!v || n.get(k) === v) n.delete(k);
    else n.set(k, v);
    setSp(n, { replace: true });
  };
  const setRange = (r) => {
    const n = new URLSearchParams(sp);
    const same = n.get('min') === r.min && n.get('max') === r.max;
    n.delete('min');
    n.delete('max');
    if (!same) {
      r.min && n.set('min', r.min);
      r.max && n.set('max', r.max);
    }
    setSp(n, { replace: true });
  };
  const clear = () => {
    const n = new URLSearchParams();
    if (q) n.set('q', q);
    if (tag) n.set('tag', tag);
    setSp(n, { replace: true });
  };
  const active = ['tamanho', 'cor', 'para', 'min', 'max'].filter((k) => sp.get(k)).length;

  const title =
    mode === 'category' ? category?.name || 'Categoria'
      : mode === 'search' ? `Busca: “${q}”`
        : TAG_TITLE[tag] || 'Todos os produtos';

  return (
    <div className="container section">
      <nav className="crumbs"><Link to="/">Início</Link> / <span>{title}</span></nav>
      <div className="catalog-head">
        <h1>{title}</h1>
        <span className="muted">{list ? `${list.length} ${list.length === 1 ? 'produto' : 'produtos'}` : ''}</span>
      </div>

      <div className="toolbar">
        <button className={`chip ${active ? 'on' : ''}`} onClick={() => setOpen((v) => !v)}>
          Filtrar{active ? ` (${active})` : ''}
        </button>
        <label className="sort">
          <span className="sr-only">Ordenar</span>
          <select value={f.sort} onChange={(e) => set('ordem', e.target.value)}>
            <option value="">Ordenar: relevância</option>
            <option value="novidades">Mais recentes</option>
            <option value="mais-vendidos">Mais vendidos</option>
            <option value="menor-preco">Menor preço</option>
            <option value="maior-preco">Maior preço</option>
          </select>
        </label>
      </div>

      {open && (
        <div className="filters">
          <div className="fgroup">
            <h4>Para</h4>
            <div className="chips">
              {['menina', 'menino'].map((g) => (
                <button key={g} className={`chip ${f.gender === g ? 'on' : ''}`} onClick={() => set('para', g)}>
                  {g === 'menina' ? 'Menina' : 'Menino'}
                </button>
              ))}
            </div>
          </div>
          {options.sizes.length > 0 && (
            <div className="fgroup">
              <h4>Tamanho</h4>
              <div className="chips">
                {options.sizes.map((s) => (
                  <button key={s} className={`chip chip-size ${f.size === s ? 'on' : ''}`} onClick={() => set('tamanho', s)}>
                    {s === 'U' ? 'Único' : s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {options.colors.length > 0 && (
            <div className="fgroup">
              <h4>Cor</h4>
              <div className="chips">
                {options.colors.map(([name, hex]) => (
                  <button key={name} className={`chip ${f.color === name ? 'on' : ''}`} onClick={() => set('cor', name)}>
                    <span className="swatch" style={{ background: hex }} /> {name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="fgroup">
            <h4>Preço</h4>
            <div className="chips">
              {PRICE_RANGES.map((r) => (
                <button key={r.label} className={`chip ${f.min === r.min && f.max === r.max ? 'on' : ''}`} onClick={() => setRange(r)}>
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          <div className="filters-foot">
            <button className="btn-link" onClick={clear}>Limpar filtros</button>
            <button className="btn btn-sm" onClick={() => setOpen(false)}>Ver {list?.length ?? ''} produtos</button>
          </div>
        </div>
      )}

      {list && list.length === 0 ? (
        <div className="empty">
          <p>Nenhum produto encontrado com esses filtros. 🧸</p>
          {active > 0 && <button className="btn btn-outline" onClick={clear}>Limpar filtros</button>}
        </div>
      ) : (
        <ProductGrid products={list || []} loading={!list} />
      )}
    </div>
  );
}
