import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useCart, useSettings } from '../lib/store.jsx';
import { whatsappUrl } from '../lib/format.js';
import { IconBag, IconSearch, IconMenu, IconClose, IconWhats } from './Icons.jsx';

export function Logo({ settings }) {
  const s = settings?.store;
  if (s?.logoUrl) return <img src={s.logoUrl} alt={s.name} className="logo-img" />;
  return (
    <span className="logo" aria-label={s?.name || 'Diva Baby'}>
      <span className="logo-mark">♥</span>
      <span>
        {s?.name || 'Diva Baby'}
        <small>moda infantil</small>
      </span>
    </span>
  );
}

export default function StoreLayout() {
  const { settings, categories } = useSettings();
  const { count, toast, setToast } = useCart();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [q, setQ] = useState('');
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    setMenu(false);
    setSearch(false);
    window.scrollTo(0, 0);
  }, [loc.pathname, loc.search]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast, setToast]);

  const submit = (e) => {
    e.preventDefault();
    if (q.trim()) nav(`/busca?q=${encodeURIComponent(q.trim())}`);
  };
  const store = settings?.store;
  const hideFloat = loc.pathname.startsWith('/finalizar') || loc.pathname.startsWith('/produto/');

  return (
    <div className="store">
      <header className="topbar">
        <div className="topbar-row container">
          <button className="icon-btn" aria-label="Abrir menu" onClick={() => setMenu(true)}>
            <IconMenu />
          </button>
          <Link to="/" className="brand">
            <Logo settings={settings} />
          </Link>
          <div className="topbar-actions">
            <button className="icon-btn" aria-label="Buscar" onClick={() => setSearch((v) => !v)}>
              <IconSearch />
            </button>
            <Link to="/carrinho" className="icon-btn cart-btn" aria-label={`Carrinho com ${count} itens`}>
              <IconBag />
              {count > 0 && <span className="badge">{count}</span>}
            </Link>
          </div>
        </div>
        {search && (
          <form className="searchbar container" onSubmit={submit} role="search">
            <IconSearch width={18} />
            <input autoFocus placeholder="Buscar vestido, sandália, tiara…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar produtos" />
            <button className="btn btn-sm">Buscar</button>
          </form>
        )}
        <nav className="catnav container" aria-label="Categorias">
          {categories.map((c) => (
            <NavLink key={c.slug} to={`/categoria/${c.slug}`}>
              {c.name}
            </NavLink>
          ))}
        </nav>
      </header>

      {menu && (
        <div className="drawer-bg" onClick={() => setMenu(false)}>
          <aside className="drawer" onClick={(e) => e.stopPropagation()} aria-label="Menu">
            <div className="drawer-head">
              <Logo settings={settings} />
              <button className="icon-btn" aria-label="Fechar menu" onClick={() => setMenu(false)}>
                <IconClose />
              </button>
            </div>
            <Link to="/">Início</Link>
            <Link to="/produtos?tag=novidades">✨ Novidades</Link>
            <Link to="/produtos?tag=mais-vendidos">💗 Mais vendidos</Link>
            <Link to="/produtos?tag=promocao">🏷️ Promoções</Link>
            <hr />
            {categories.map((c) => (
              <Link key={c.slug} to={`/categoria/${c.slug}`}>
                <span className="emoji">{c.emoji}</span> {c.name}
              </Link>
            ))}
            <hr />
            <Link to="/sobre">Sobre a loja</Link>
            <Link to="/trocas-e-envios">Trocas e envios</Link>
            <Link to="/privacidade">Privacidade</Link>
          </aside>
        </div>
      )}

      <main>
        <Outlet />
      </main>

      <footer className="footer">
        <div className="container footer-grid">
          <div>
            <Logo settings={settings} />
            <p>{store?.tagline}</p>
          </div>
          <div>
            <h4>Loja física</h4>
            <p>
              {store?.address.street} — {store?.address.city}-{store?.address.state}
              <br />
              {store?.hours}
            </p>
          </div>
          <div>
            <h4>Ajuda</h4>
            <Link to="/sobre">Sobre a loja</Link>
            <Link to="/trocas-e-envios">Trocas e envios</Link>
            <Link to="/privacidade">Política de privacidade</Link>
            {store?.instagram && (
              <a href={`https://instagram.com/${store.instagram}`} target="_blank" rel="noreferrer">
                Instagram @{store.instagram}
              </a>
            )}
          </div>
        </div>
        <p className="footer-note">Enviamos para todo o Brasil 💗</p>
      </footer>

      {store?.whatsapp && !hideFloat && (
        <a className="wa-float" href={whatsappUrl(store.whatsapp, 'Olá! Vim pelo site da Diva Baby 💗')} target="_blank" rel="noreferrer" aria-label="Falar no WhatsApp">
          <IconWhats />
        </a>
      )}

      {toast && (
        <div className="toast" role="status" key={toast.at}>
          {toast.text} <Link to="/carrinho">Ver carrinho</Link>
        </div>
      )}
    </div>
  );
}
