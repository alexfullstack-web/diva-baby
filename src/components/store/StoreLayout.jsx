import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Search, Heart, ShoppingBag, User, Menu, X, Home, Store, Tag, Truck, RefreshCcw, Info, Phone, Shield,
  MessageCircle, MapPin, Clock, CreditCard, LayoutGrid,
} from 'lucide-react';
import { Instagram } from '../icons.jsx';
import { useStore } from '../../hooks/useStore.jsx';
import { Toasts, cx } from '../ui.jsx';
import { fmtPhone, whatsappLink } from '../../lib/format.js';

export function Logo({ className = 'h-11' }) {
  const { settings } = useStore();
  const src = settings?.store.logoUrl;
  return src
    ? <img src={src} alt={settings.store.name} className={cx('w-auto', className)} />
    : <span className="font-display text-2xl font-bold text-rose">{settings?.store.name || 'Diva Baby'}</span>;
}

function SearchBox({ onDone, autoFocus }) {
  const [q, setQ] = useState('');
  const nav = useNavigate();
  return (
    <form role="search" className="relative w-full" onSubmit={(e) => { e.preventDefault(); if (q.trim()) { nav(`/busca?q=${encodeURIComponent(q.trim())}`); onDone?.(); } }}>
      <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
      <input autoFocus={autoFocus} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar vestido, sandália, laço…"
        aria-label="Buscar produtos" className="input min-h-11 rounded-full pl-11" />
    </form>
  );
}

function IconLink({ to, label, icon: Icon, badge }) {
  return (
    <Link to={to} className="relative grid size-11 place-items-center rounded-full text-ink transition hover:bg-petal" aria-label={badge ? `${label} (${badge})` : label} title={label}>
      <Icon className="size-[22px]" strokeWidth={1.9} />
      {badge > 0 && <span className="absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] font-extrabold text-white">{badge}</span>}
    </Link>
  );
}

export default function StoreLayout() {
  const { settings, categories, cartCount, favorites, toasts } = useStore();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const loc = useLocation();
  useEffect(() => { setMenu(false); setSearch(false); window.scrollTo(0, 0); }, [loc.pathname, loc.search]);
  const s = settings?.store;
  const showFloat = !['/checkout', '/carrinho'].includes(loc.pathname) && !loc.pathname.startsWith('/pedido/');

  const nav = [
    ['/', 'Início', Home], ['/loja', 'Loja', Store], ['/loja?tag=promocoes', 'Promoções', Tag],
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="bg-mint-dark px-4 py-1.5 text-center text-xs font-bold text-white">
        <Truck className="mr-1.5 inline size-4 align-[-3px]" />Enviamos para todo o Brasil · Retirada grátis em Floriano-PI
      </div>
      <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 sm:h-20 sm:px-5">
          <button className="grid size-11 place-items-center rounded-full hover:bg-petal lg:hidden" onClick={() => setMenu(true)} aria-label="Abrir menu">
            <Menu className="size-6" strokeWidth={1.9} />
          </button>
          <Link to="/" className="mx-auto shrink-0 lg:mx-0" aria-label="Página inicial"><Logo className="h-11 sm:h-14" /></Link>
          <nav className="ml-6 hidden items-center gap-1 lg:flex" aria-label="Principal">
            {nav.map(([to, label]) => (
              <NavLink key={to} to={to} end className={({ isActive }) => cx('rounded-full px-4 py-2 text-[15px] font-bold transition hover:bg-petal', isActive && to === '/' ? 'text-brand' : '')}>{label}</NavLink>
            ))}
            <div className="group relative">
              <button className="rounded-full px-4 py-2 text-[15px] font-bold hover:bg-petal" aria-haspopup="true">Categorias</button>
              <div className="invisible absolute left-0 top-full z-40 w-60 rounded-2xl bg-white p-2 opacity-0 shadow-xl ring-1 ring-line transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                {categories.map((c) => <Link key={c.slug} to={`/categoria/${c.slug}`} className="block rounded-xl px-3 py-2.5 font-semibold hover:bg-petal">{c.name}</Link>)}
              </div>
            </div>
          </nav>
          <div className="ml-auto hidden w-72 lg:block"><SearchBox /></div>
          <div className="flex items-center lg:ml-2">
            <button className="grid size-11 place-items-center rounded-full hover:bg-petal lg:hidden" onClick={() => setSearch((v) => !v)} aria-label="Buscar" aria-expanded={search}>
              <Search className="size-[22px]" strokeWidth={1.9} />
            </button>
            <span className="hidden sm:block"><IconLink to="/favoritos" label="Favoritos" icon={Heart} badge={favorites.length} /></span>
            <span className="hidden sm:block"><IconLink to="/meus-pedidos" label="Minha conta — meus pedidos" icon={User} /></span>
            <IconLink to="/carrinho" label="Carrinho" icon={ShoppingBag} badge={cartCount} />
          </div>
        </div>
        {search && <div className="mx-auto max-w-6xl px-3 pb-3 lg:hidden"><SearchBox autoFocus onDone={() => setSearch(false)} /></div>}
        <nav className="no-scrollbar mx-auto flex max-w-6xl gap-2 overflow-x-auto px-3 pb-3 lg:hidden" aria-label="Categorias">
          {categories.map((c) => (
            <NavLink key={c.slug} to={`/categoria/${c.slug}`}
              className={({ isActive }) => cx('shrink-0 rounded-full border px-4 py-1.5 text-sm font-bold', isActive ? 'border-brand bg-brand text-white' : 'border-line bg-white text-muted')}>
              {c.name}
            </NavLink>
          ))}
        </nav>
      </header>

      {menu && (
        <div className="fixed inset-0 z-50 bg-ink/40" onClick={() => setMenu(false)}>
          <aside className="animate-fade-up flex h-full w-[min(330px,88vw)] flex-col overflow-y-auto bg-white p-4" onClick={(e) => e.stopPropagation()} aria-label="Menu">
            <div className="mb-3 flex items-center justify-between">
              <Logo className="h-11" />
              <button className="grid size-11 place-items-center rounded-full hover:bg-petal" onClick={() => setMenu(false)} aria-label="Fechar menu"><X className="size-6" /></button>
            </div>
            {[...nav, ['/favoritos', 'Favoritos', Heart], ['/meus-pedidos', 'Meus pedidos', User]].map(([to, label, Icon]) => (
              <Link key={to} to={to} className="flex items-center gap-3 rounded-2xl px-3 py-3 font-bold hover:bg-petal"><Icon className="size-5 text-rose" />{label}</Link>
            ))}
            <p className="mt-3 px-3 text-xs font-extrabold uppercase tracking-wider text-muted">Categorias</p>
            {categories.map((c) => (
              <Link key={c.slug} to={`/categoria/${c.slug}`} className="flex items-center gap-3 rounded-2xl px-3 py-3 font-semibold hover:bg-petal">
                <LayoutGrid className="size-5 text-mint-dark" />{c.name}<span className="ml-auto text-xs text-muted">{c.productCount}</span>
              </Link>
            ))}
            <p className="mt-3 px-3 text-xs font-extrabold uppercase tracking-wider text-muted">Ajuda</p>
            {[['/sobre', 'Sobre a loja', Info], ['/entregas', 'Entregas e envios', Truck], ['/trocas', 'Trocas e devoluções', RefreshCcw], ['/contato', 'Contato', Phone], ['/privacidade', 'Privacidade', Shield]].map(([to, label, Icon]) => (
              <Link key={to} to={to} className="flex items-center gap-3 rounded-2xl px-3 py-3 font-semibold hover:bg-petal"><Icon className="size-5 text-muted" />{label}</Link>
            ))}
          </aside>
        </div>
      )}

      <main className="flex-1"><Outlet /></main>

      <footer className="mt-12 border-t border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Logo className="h-14" />
            <p className="mt-3 text-sm text-muted">{s?.tagline}. Loja física em Floriano-PI e vendas online para todo o Brasil.</p>
          </div>
          <div>
            <h4 className="mb-3 text-base">Loja</h4>
            <ul className="space-y-2 text-sm">
              {categories.map((c) => <li key={c.slug}><Link className="hover:text-brand" to={`/categoria/${c.slug}`}>{c.name}</Link></li>)}
              <li><Link className="hover:text-brand" to="/loja?tag=promocoes">Promoções</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="mb-3 text-base">Ajuda</h4>
            <ul className="space-y-2 text-sm">
              <li><Link className="hover:text-brand" to="/sobre">Sobre a loja</Link></li>
              <li><Link className="hover:text-brand" to="/entregas">Entregas e envios</Link></li>
              <li><Link className="hover:text-brand" to="/trocas">Trocas e devoluções</Link></li>
              <li><Link className="hover:text-brand" to="/meus-pedidos">Acompanhar pedido</Link></li>
              <li><Link className="hover:text-brand" to="/privacidade">Política de privacidade</Link></li>
              <li><Link className="hover:text-brand" to="/contato">Contato</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="mb-3 text-base">Contato</h4>
            <ul className="space-y-2.5 text-sm">
              <li className="flex gap-2"><MapPin className="size-4 shrink-0 text-rose" />{s?.address.street} — {s?.address.city}-{s?.address.state}</li>
              <li className="flex gap-2"><Clock className="size-4 shrink-0 text-rose" />{s?.hours}</li>
              {s?.whatsapp && <li className="flex gap-2"><MessageCircle className="size-4 shrink-0 text-rose" /><a className="hover:text-brand" href={whatsappLink(s.whatsapp)} target="_blank" rel="noreferrer">{fmtPhone(s.whatsapp)}</a></li>}
              {s?.instagram && <li className="flex gap-2"><Instagram className="size-4 shrink-0 text-rose" /><a className="hover:text-brand" href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noreferrer">@{s.instagram}</a></li>}
              <li className="flex gap-2"><CreditCard className="size-4 shrink-0 text-rose" />Pix, cartão ou combinar com a loja</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-line px-5 py-4 text-center text-xs text-muted">
          © {new Date().getFullYear()} {s?.name || 'Diva Baby'} · Ambiente de demonstração: produtos, preços e pedidos fictícios.
        </div>
      </footer>

      {/* Barra inferior no celular */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden" aria-label="Atalhos">
        {[['/', 'Início', Home], ['/loja', 'Loja', Store], ['/favoritos', 'Favoritos', Heart], ['/meus-pedidos', 'Pedidos', User]].map(([to, label, Icon]) => (
          <NavLink key={to} to={to} end className={({ isActive }) => cx('flex flex-col items-center gap-0.5 py-2 text-[11px] font-bold', isActive ? 'text-brand' : 'text-muted')}>
            <Icon className="size-5" />{label}
          </NavLink>
        ))}
      </nav>
      <div className="h-16 sm:hidden" />

      {s?.whatsapp && showFloat && (
        <a href={whatsappLink(s.whatsapp, 'Olá! Vim pelo site da Diva Baby.')} target="_blank" rel="noreferrer" aria-label="Falar no WhatsApp"
          className="no-print fixed bottom-20 right-4 z-30 grid size-14 place-items-center rounded-full bg-[#25D366] text-white shadow-lg shadow-emerald-600/30 transition hover:scale-105 sm:bottom-6">
          <MessageCircle className="size-7" strokeWidth={2} />
        </a>
      )}
      <Toasts toasts={toasts} />
    </div>
  );
}
