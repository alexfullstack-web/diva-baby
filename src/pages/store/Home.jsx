import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Truck, Store, MessageCircle, Ruler, ShieldCheck, MapPin, Clock } from 'lucide-react';
import { Instagram } from '../../components/icons.jsx';
import { storeApi } from '../../services/api.js';
import { useStore, useAsync } from '../../hooks/useStore.jsx';
import { ProductGrid } from '../../components/store/ProductCard.jsx';
import { Illustration } from '../../components/store/ProductImage.jsx';
import { Skeleton, cx } from '../../components/ui.jsx';
import { fmtPhone, whatsappLink } from '../../lib/format.js';

function HeroBanners({ banners }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!banners || banners.length < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % banners.length), 6000);
    return () => clearInterval(t);
  }, [banners]);
  if (!banners) return <Skeleton className="mx-auto h-[420px] max-w-6xl rounded-none sm:rounded-3xl" />;
  if (!banners.length) return null;
  const b = banners[i];
  const go = (d) => setI((v) => (v + d + banners.length) % banners.length);
  return (
    <section className="relative mx-auto max-w-6xl overflow-hidden sm:mt-5 sm:rounded-[2rem]" style={{ background: b.background }} aria-roledescription="carrossel" aria-label="Destaques">
      <div key={b.id} className="animate-fade-up grid min-h-[360px] items-center gap-4 px-6 pb-12 pt-6 sm:grid-cols-[1.1fr_.9fr] sm:px-12 sm:py-10">
        <div className="order-2 sm:order-1">
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-mint-dark">Moda infantil · enxoval & kids</p>
          <h1 className="text-[2rem] leading-[1.05] text-ink sm:text-5xl">{b.title}</h1>
          <p className="mt-3 max-w-md text-base text-ink/75 sm:text-lg">{b.subtitle}</p>
          {b.ctaLabel && <Link to={b.ctaLink} className="btn-primary mt-6">{b.ctaLabel}<ArrowRight className="size-5" /></Link>}
        </div>
        <div className="order-1 flex justify-center sm:order-2">
          {b.imageUrl ? (
            <div className="relative w-44 sm:w-80">
              <span className="absolute -left-4 -top-4 size-16 rounded-full bg-white/60" />
              <span className="absolute -bottom-3 -right-3 size-10 rounded-full bg-gold/40" />
              <img src={b.imageUrl} alt="" className="relative aspect-[4/5] w-full rounded-[2rem] object-cover shadow-xl ring-8 ring-white/70" fetchPriority="high" />
            </div>
          ) : (
            <div className="grid size-44 place-items-center rounded-full bg-white/60 sm:size-72"><Truck className="size-24 text-mint-dark" strokeWidth={1.3} /></div>
          )}
        </div>
      </div>
      {banners.length > 1 && (
        <>
          <div className="absolute bottom-3 right-4 hidden gap-2 sm:flex">
            <button onClick={() => go(-1)} className="grid size-11 place-items-center rounded-full bg-white/85 shadow" aria-label="Banner anterior"><ChevronLeft /></button>
            <button onClick={() => go(1)} className="grid size-11 place-items-center rounded-full bg-white/85 shadow" aria-label="Próximo banner"><ChevronRight /></button>
          </div>
          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2">
            {banners.map((x, k) => (
              <button key={x.id} onClick={() => setI(k)} aria-label={`Banner ${k + 1}`} aria-current={k === i}
                className={cx('h-2.5 rounded-full transition-all', k === i ? 'w-7 bg-brand' : 'w-2.5 bg-white')} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function Section({ title, link, linkLabel = 'Ver todos', children, subtitle }) {
  return (
    <section className="mx-auto mt-12 max-w-6xl px-4 sm:px-5">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl">{title}</h2>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        </div>
        {link && <Link to={link} className="inline-flex shrink-0 items-center gap-1 text-sm font-extrabold text-brand hover:underline">{linkLabel}<ArrowRight className="size-4" /></Link>}
      </div>
      {children}
    </section>
  );
}

export function CategoryCard({ c }) {
  return (
    <Link to={`/categoria/${c.slug}`} className="group flex flex-col overflow-hidden rounded-3xl bg-white shadow-soft transition hover:-translate-y-0.5">
      <div className="relative aspect-[4/5] overflow-hidden" style={{ background: c.color }}>
        {c.imageUrl
          ? <img src={c.imageUrl} alt="" loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-105" />
          : <Illustration category={c.slug} hex={{ 'calcados-meninas': '#C9B2E4', 'calcados-meninos': '#8EC3E6', 'moda-praia': '#7FC9B1' }[c.slug] || '#EFA8AC'} label={c.name} />}
      </div>
      <div className="flex items-center justify-between gap-2 p-3">
        <div>
          <h3 className="font-display text-[15px] leading-tight sm:text-base">{c.name}</h3>
          <p className="text-xs text-muted">{c.productCount} {c.productCount === 1 ? 'produto' : 'produtos'}</p>
        </div>
        <ArrowRight className="size-4 shrink-0 text-rose transition group-hover:translate-x-0.5" />
      </div>
    </Link>
  );
}

export default function Home() {
  const { settings, categories } = useStore();
  const banners = useAsync(() => storeApi.banners(), []);
  const news = useAsync(() => storeApi.products({ tag: 'novidades', limit: 8 }), []);
  const best = useAsync(() => storeApi.products({ tag: 'mais-vendidos', limit: 4 }), []);
  const promo = useAsync(() => storeApi.products({ tag: 'promocoes', limit: 4 }), []);
  const s = settings?.store;

  return (
    <>
      <HeroBanners banners={banners.data} />

      <Section title="Categorias" subtitle="Organizadas como nos destaques do Instagram">
        <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
          {(categories.length ? categories : Array(5).fill(null)).map((c, i) =>
            c ? <div key={c.slug} className="w-[42%] shrink-0 snap-start sm:w-auto"><CategoryCard c={c} /></div>
              : <Skeleton key={i} className="aspect-[4/6] w-[42%] shrink-0 sm:w-auto" />)}
        </div>
      </Section>

      <Section title="Novidades" link="/loja?tag=novidades">
        <ProductGrid products={news.data || []} loading={news.loading} count={8} />
      </Section>

      <section className="mx-auto mt-12 max-w-6xl px-4 sm:px-5">
        <div className="relative overflow-hidden rounded-[2rem] bg-mint-dark px-6 py-8 text-white sm:flex sm:items-center sm:justify-between sm:px-10">
          <span className="absolute -right-10 -top-10 size-40 rounded-full bg-white/10" />
          <div className="relative flex items-center gap-4">
            <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15"><Truck className="size-8" /></div>
            <div>
              <h2 className="text-2xl text-white">Enviamos para todo o Brasil</h2>
              <p className="text-white/85">Ou retire sem custo na loja, na Rua Castro Alves, 696 — Floriano-PI.</p>
            </div>
          </div>
          <Link to="/entregas" className="btn relative mt-5 bg-white text-mint-dark sm:mt-0">Como funciona</Link>
        </div>
      </section>

      <Section title="Mais vendidos" link="/loja?tag=mais-vendidos">
        <ProductGrid products={best.data || []} loading={best.loading} />
      </Section>

      {(promo.loading || promo.data?.length > 0) && (
        <Section title="Promoções" link="/loja?tag=promocoes" subtitle="Preços especiais por tempo limitado">
          <ProductGrid products={promo.data || []} loading={promo.loading} />
        </Section>
      )}

      <Section title="Por que comprar na Diva Baby">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [MessageCircle, 'Pedido direto no WhatsApp', 'Seu pedido chega organizado para a loja confirmar.'],
            [Ruler, 'Tabela de medidas', 'Escolha o tamanho certo com segurança.'],
            [Store, 'Retire na loja', 'Sem custo, em Floriano-PI.'],
            [ShieldCheck, 'Seus dados protegidos', 'Usados só para entregar o seu pedido.'],
          ].map(([Icon, t, d]) => (
            <div key={t} className="flex gap-3 rounded-3xl bg-white p-4 shadow-soft">
              <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-petal text-brand"><Icon className="size-6" /></div>
              <div><h3 className="font-sans text-[15px] font-extrabold">{t}</h3><p className="text-sm text-muted">{d}</p></div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Visite a loja">
        <div className="grid gap-4 rounded-[2rem] bg-white p-6 shadow-soft sm:grid-cols-3">
          <p className="flex gap-3"><MapPin className="size-5 shrink-0 text-rose" /><span><b>Endereço</b><br />{s?.address.street}<br />{s?.address.city}-{s?.address.state}</span></p>
          <p className="flex gap-3"><Clock className="size-5 shrink-0 text-rose" /><span><b>Horário</b><br />{s?.hours}</span></p>
          <p className="flex gap-3"><MessageCircle className="size-5 shrink-0 text-rose" /><span><b>WhatsApp</b><br />
            {s && <a className="text-brand underline" href={whatsappLink(s.whatsapp)} target="_blank" rel="noreferrer">{fmtPhone(s.whatsapp)}</a>}
            {s?.instagram && <><br /><Instagram className="mr-1 inline size-4" />@{s.instagram}</>}</span></p>
        </div>
      </Section>
    </>
  );
}
