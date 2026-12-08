import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cached } from '../lib/api.js';
import { useSettings } from '../lib/store.jsx';
import { ProductGrid } from '../components/ProductCard.jsx';
import { IconTruck, IconStore, IconWhats } from '../components/Icons.jsx';
import { brl } from '../lib/format.js';

function Banner({ banners }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!banners?.length || banners.length < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % banners.length), 5000);
    return () => clearInterval(t);
  }, [banners]);
  if (!banners?.length) return null;
  const b = banners[i];
  return (
    <section className="hero" style={{ background: b.color }}>
      {b.imageUrl && <img className="hero-img" src={b.imageUrl} alt="" />}
      <div className="hero-text container">
        <h1>{b.title}</h1>
        <p>{b.subtitle}</p>
        {b.cta && (
          <Link to={b.link || '/produtos'} className="btn">
            {b.cta}
          </Link>
        )}
      </div>
      {!b.imageUrl && (
        <div className="hero-deco" aria-hidden="true">
          <span>🎀</span><span>☁️</span><span>⭐</span><span>💗</span>
        </div>
      )}
      {banners.length > 1 && (
        <div className="hero-dots">
          {banners.map((_, k) => (
            <button key={k} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`Banner ${k + 1}`} />
          ))}
        </div>
      )}
    </section>
  );
}

export default function Home() {
  const { settings, categories } = useSettings();
  const [news, setNews] = useState(null);
  const [best, setBest] = useState(null);

  useEffect(() => {
    cached('/products?tag=novidades&limit=8').then(setNews);
    cached('/products?tag=mais-vendidos&sort=mais-vendidos&limit=8').then(setBest);
  }, []);

  return (
    <>
      <Banner banners={settings?.banners} />

      <section className="container section">
        <div className="cats">
          {categories.map((c) => (
            <Link key={c.slug} to={`/categoria/${c.slug}`} className="cat" style={{ '--c': c.color }}>
              <span className="cat-emoji">{c.emoji}</span>
              <span>{c.name}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="perks container">
        <div><IconTruck /> <span><b>Enviamos para todo o Brasil</b>{settings?.shipping.freeAbove > 0 && <> · frete grátis acima de {brl(settings.shipping.freeAbove)}</>}</span></div>
        <div><IconStore /> <span><b>Retire na loja</b> em Floriano-PI</span></div>
        <div><IconWhats width={22} height={22} /> <span><b>Pedido direto no WhatsApp</b>, já organizado</span></div>
      </section>

      <section className="container section">
        <div className="section-head">
          <h2>Novidades</h2>
          <Link to="/produtos?tag=novidades">Ver todas</Link>
        </div>
        <ProductGrid products={news || []} loading={!news} />
      </section>

      <section className="container section">
        <div className="section-head">
          <h2>Mais vendidos</h2>
          <Link to="/produtos?tag=mais-vendidos">Ver todos</Link>
        </div>
        <ProductGrid products={best || []} loading={!best} />
      </section>
    </>
  );
}
