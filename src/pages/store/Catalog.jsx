import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X, SearchX, PackageCheck } from 'lucide-react';
import { storeApi } from '../../services/api.js';
import { useStore, useAsync } from '../../hooks/useStore.jsx';
import { ProductGrid } from '../../components/store/ProductCard.jsx';
import { Illustration } from '../../components/store/ProductImage.jsx';
import { EmptyState, cx } from '../../components/ui.jsx';
import { sizeLabel } from '../../lib/format.js';

const TAGS = { novidades: 'Novidades', 'mais-vendidos': 'Mais vendidos', promocoes: 'Promoções' };
const PRICES = [['', '50', 'Até R$ 50'], ['50', '100', 'R$ 50 a 100'], ['100', '150', 'R$ 100 a 150'], ['150', '', 'Acima de R$ 150']];
const SORTS = [['recentes', 'Mais recentes'], ['mais-vendidos', 'Mais vendidos'], ['menor-preco', 'Menor preço'], ['maior-preco', 'Maior preço']];
const FILTER_KEYS = ['tamanho', 'cor', 'para', 'min', 'max', 'estoque'];

export default function Catalog({ mode }) {
  const { slug } = useParams();
  const [sp, setSp] = useSearchParams();
  const { categories } = useStore();
  const [open, setOpen] = useState(false);
  const q = sp.get('q') || '';
  const tag = sp.get('tag') || '';
  const category = mode === 'category' ? categories.find((c) => c.slug === slug) : null;

  const base = useMemo(() => ({ ...(mode === 'category' && { category: slug }), ...(mode === 'search' && { q }), ...(tag && { tag }) }), [mode, slug, q, tag]);
  const params = {
    ...base, size: sp.get('tamanho') || undefined, color: sp.get('cor') || undefined, gender: sp.get('para') || undefined,
    min: sp.get('min') || undefined, max: sp.get('max') || undefined, inStock: sp.get('estoque') || undefined,
    sort: sp.get('ordem') || (tag === 'mais-vendidos' ? 'mais-vendidos' : 'recentes'),
  };
  const all = useAsync(() => storeApi.products({ ...base, limit: 200 }), [JSON.stringify(base)]);
  const list = useAsync(() => storeApi.products({ ...params, limit: 200 }), [JSON.stringify(params)]);

  useEffect(() => {
    document.title = `${category?.name || TAGS[tag] || (q ? `Busca: ${q}` : 'Loja')} · Diva Baby`;
  }, [category, tag, q]);

  const options = useMemo(() => {
    const sizes = new Set(); const colors = new Map();
    (all.data || []).forEach((p) => { p.sizes.forEach((s) => sizes.add(s)); p.colors.forEach((c) => colors.set(c.name, c.hex)); });
    return { sizes: [...sizes].sort((a, b) => (Number(a) || 999) - (Number(b) || 999)), colors: [...colors] };
  }, [all.data]);

  const toggle = (k, v) => { const n = new URLSearchParams(sp); n.get(k) === v || !v ? n.delete(k) : n.set(k, v); setSp(n, { replace: true }); };
  const setRange = ([min, max]) => {
    const n = new URLSearchParams(sp); const same = (n.get('min') || '') === min && (n.get('max') || '') === max;
    n.delete('min'); n.delete('max'); if (!same) { min && n.set('min', min); max && n.set('max', max); } setSp(n, { replace: true });
  };
  const clear = () => { const n = new URLSearchParams(sp); FILTER_KEYS.forEach((k) => n.delete(k)); setSp(n, { replace: true }); };
  const active = FILTER_KEYS.filter((k) => sp.get(k) && k !== 'max').length + (sp.get('max') && !sp.get('min') ? 1 : 0);
  const title = category?.name || (mode === 'search' ? `Resultados para “${q}”` : TAGS[tag] || 'Todos os produtos');

  const Filters = (
    <div className="space-y-5">
      <div>
        <h4 className="mb-2 text-sm text-muted">Para</h4>
        <div className="flex flex-wrap gap-2">
          {['menina', 'menino'].map((g) => <button key={g} className={cx('chip', sp.get('para') === g && 'chip-on')} onClick={() => toggle('para', g)} aria-pressed={sp.get('para') === g}>{g === 'menina' ? 'Menina' : 'Menino'}</button>)}
        </div>
      </div>
      {options.sizes.length > 1 && (
        <div>
          <h4 className="mb-2 text-sm text-muted">Tamanho</h4>
          <div className="flex flex-wrap gap-2">
            {options.sizes.map((s) => <button key={s} className={cx('chip min-w-12 justify-center px-3', sp.get('tamanho') === s && 'chip-on')} onClick={() => toggle('tamanho', s)} aria-pressed={sp.get('tamanho') === s}>{sizeLabel(s)}</button>)}
          </div>
        </div>
      )}
      {options.colors.length > 0 && (
        <div>
          <h4 className="mb-2 text-sm text-muted">Cor</h4>
          <div className="flex flex-wrap gap-2">
            {options.colors.map(([name, hex]) => (
              <button key={name} className={cx('chip', sp.get('cor') === name && 'chip-on')} onClick={() => toggle('cor', name)} aria-pressed={sp.get('cor') === name}>
                <span className="size-4 rounded-full ring-1 ring-black/10" style={{ background: hex }} />{name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div>
        <h4 className="mb-2 text-sm text-muted">Faixa de preço</h4>
        <div className="flex flex-wrap gap-2">
          {PRICES.map(([min, max, label]) => {
            const on = (sp.get('min') || '') === min && (sp.get('max') || '') === max && (min || max);
            return <button key={label} className={cx('chip', on && 'chip-on')} onClick={() => setRange([min, max])} aria-pressed={!!on}>{label}</button>;
          })}
        </div>
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-bold">
        <input type="checkbox" className="size-5 accent-[var(--c-primary)]" checked={sp.get('estoque') === '1'} onChange={(e) => toggle('estoque', e.target.checked ? '1' : '')} />
        <PackageCheck className="size-5 text-mint-dark" /> Somente com estoque
      </label>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-5">
      <nav className="text-sm text-muted" aria-label="Você está em"><Link to="/" className="hover:text-brand">Início</Link> / <span>{title}</span></nav>

      {category ? (
        <header className="mt-3 flex items-center gap-4 overflow-hidden rounded-[2rem] p-4 sm:p-6" style={{ background: category.color }}>
          <div className="h-28 w-24 shrink-0 overflow-hidden rounded-2xl bg-white/60 sm:h-36 sm:w-28">
            {category.imageUrl ? <img src={category.imageUrl} alt="" className="size-full object-cover" /> : <Illustration category={category.slug} hex="#EFA8AC" label={category.name} />}
          </div>
          <div>
            <h1 className="text-3xl sm:text-4xl">{category.name}</h1>
            <p className="text-ink/70">{category.description}</p>
            <p className="mt-1 text-sm font-bold text-ink/60">{category.productCount} {category.productCount === 1 ? 'produto' : 'produtos'}</p>
          </div>
        </header>
      ) : <h1 className="mt-3 text-3xl">{title}</h1>}

      <div className="sticky top-[7.6rem] z-20 -mx-4 mt-4 flex items-center justify-between gap-2 bg-cream/95 px-4 py-2 backdrop-blur sm:top-20 lg:hidden">
        <button className={cx('chip', active && 'chip-on')} onClick={() => setOpen(true)}><SlidersHorizontal className="size-4" />Filtrar{active ? ` (${active})` : ''}</button>
        <select aria-label="Ordenar" className="input min-h-11 w-auto rounded-full py-0 text-sm font-bold" value={params.sort} onChange={(e) => toggle('ordem', e.target.value)}>
          {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      <div className="mt-4 lg:grid lg:grid-cols-[260px_1fr] lg:gap-8">
        <aside className="hidden lg:block">
          <div className="sticky top-28 rounded-3xl bg-white p-5 shadow-soft">
            <div className="mb-4 flex items-center justify-between"><h3 className="text-lg">Filtros</h3>{active > 0 && <button className="text-sm font-bold text-brand" onClick={clear}>Limpar</button>}</div>
            {Filters}
          </div>
        </aside>
        <div>
          <div className="mb-4 hidden items-center justify-between lg:flex">
            <p className="text-sm text-muted">{list.data ? `${list.data.length} ${list.data.length === 1 ? 'produto encontrado' : 'produtos encontrados'}` : 'Carregando…'}</p>
            <label className="flex items-center gap-2 text-sm font-bold">Ordenar por
              <select className="input min-h-10 w-auto rounded-full py-0 text-sm" value={params.sort} onChange={(e) => toggle('ordem', e.target.value)}>
                {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          </div>
          <p className="mb-3 text-sm text-muted lg:hidden">{list.data ? `${list.data.length} ${list.data.length === 1 ? 'produto' : 'produtos'}` : ''}</p>
          {list.data && list.data.length === 0 ? (
            <EmptyState icon={SearchX} title="Nenhum produto encontrado" text={active ? 'Tente tirar algum filtro.' : 'Tente buscar por outra palavra.'}
              action={active ? <button className="btn-outline" onClick={clear}>Limpar filtros</button> : <Link to="/loja" className="btn-primary">Ver todos os produtos</Link>} />
          ) : <ProductGrid products={list.data || []} loading={list.loading} count={6} />}
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-ink/40 lg:hidden" onClick={() => setOpen(false)}>
          <div className="animate-fade-up absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-[2rem] bg-white p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Filtros">
            <div className="mb-4 flex items-center justify-between"><h3 className="text-xl">Filtrar</h3><button className="grid size-10 place-items-center rounded-full hover:bg-petal" onClick={() => setOpen(false)} aria-label="Fechar"><X /></button></div>
            {Filters}
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button className="btn-ghost" onClick={clear}>Limpar</button>
              <button className="btn-primary" onClick={() => setOpen(false)}>Ver {list.data?.length ?? ''} produtos</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
