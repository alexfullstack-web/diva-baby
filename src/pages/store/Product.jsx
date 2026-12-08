import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Heart, Ruler, Truck, Store, ShoppingBag, MessageCircle, CheckCircle2, AlertTriangle, XCircle, PackageX } from 'lucide-react';
import { storeApi } from '../../services/api.js';
import { useStore, useAsync } from '../../hooks/useStore.jsx';
import ProductImage from '../../components/store/ProductImage.jsx';
import { ProductGrid } from '../../components/store/ProductCard.jsx';
import { Price, QtyStepper, Modal, Skeleton, EmptyState, cx } from '../../components/ui.jsx';
import { SIZE_CHARTS } from '../../lib/sizeCharts.js';
import { GENDER, sizeLabel, whatsappLink } from '../../lib/format.js';

export default function Product() {
  const { slug } = useParams();
  const nav = useNavigate();
  const { settings, addToCart, toast, isFavorite, toggleFavorite, cart } = useStore();
  const { data, error, loading } = useAsync(() => storeApi.product(slug), [slug]);
  const [color, setColor] = useState(null);
  const [size, setSize] = useState(null);
  const [qty, setQty] = useState(1);
  const [img, setImg] = useState(0);
  const [chart, setChart] = useState(false);
  const [warn, setWarn] = useState('');
  const gal = useRef(null);
  const p = data?.product;

  useEffect(() => {
    if (!p) return;
    const first = p.colors.find((c) => p.variants.some((v) => v.color === c.name && v.quantity > 0)) || p.colors[0];
    setColor(first.name);
    setSize(p.sizes.length === 1 ? p.sizes[0] : null);
    setQty(1); setImg(0); setWarn('');
    document.title = `${p.name} · ${settings?.store.name || 'Diva Baby'}`;
    document.querySelector('meta[name="description"]')?.setAttribute('content', p.description.slice(0, 155));
  }, [p, settings]);

  // ao trocar de cor, a galeria volta para a primeira foto daquela cor
  useEffect(() => { setImg(0); gal.current?.scrollTo({ left: 0 }); }, [color]);

  const variant = useMemo(() => p?.variants.find((v) => v.color === color && v.size === size), [p, color, size]);
  const qtyOf = (s, c = color) => p?.variants.find((v) => v.color === c && v.size === s)?.quantity ?? 0;
  const images = useMemo(() => {
    if (!p) return [];
    // fotos da cor escolhida primeiro, depois as que valem para todas as cores
    return [...p.images.filter((i) => i.color && i.color === color), ...p.images.filter((i) => !i.color)];
  }, [p, color]);

  if (loading) return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-6 sm:grid-cols-2">
      <Skeleton className="aspect-[4/5]" /><div className="space-y-3"><Skeleton className="h-8 w-3/4" /><Skeleton className="h-8 w-1/3" /><Skeleton className="h-28" /></div>
    </div>
  );
  if (error || !p) return <EmptyState icon={PackageX} title="Produto não encontrado" text="Ele pode ter saído da loja." action={<Link to="/loja" className="btn-primary">Ver produtos</Link>} />;

  const hex = p.colors.find((c) => c.name === color)?.hex;
  const inCart = cart.find((i) => i.variantId === variant?.id)?.quantity || 0;
  const available = Math.max(0, (variant?.quantity ?? 0) - inCart);
  const colorOut = (c) => p.sizes.every((s) => qtyOf(s, c) === 0);
  const fav = isFavorite(p.id);
  const sc = SIZE_CHARTS[p.categoryKind];
  const slides = images.length ? images : [null, null];

  const goImg = (i) => { setImg(i); gal.current?.scrollTo({ left: i * gal.current.clientWidth, behavior: 'smooth' }); };

  function add(buyNow) {
    if (!size) return setWarn('Escolha o tamanho para continuar.');
    if (!variant || variant.quantity === 0) return setWarn('Este tamanho está esgotado nesta cor.');
    if (available < 1) return setWarn('Você já colocou no carrinho todas as unidades disponíveis.');
    setWarn('');
    addToCart({
      variantId: variant.id, productId: p.id, slug: p.slug, name: p.name, size, color, colorHex: hex,
      priceCents: p.finalPriceCents, image: images[0]?.thumb || images[0]?.url || null, categorySlug: p.categorySlug,
      quantity: Math.min(qty, available), maxQty: variant.quantity,
    });
    if (buyNow) return nav('/carrinho');
    toast(`${p.name} foi para o carrinho`, 'success', <Link to="/carrinho" className="ml-1 whitespace-nowrap text-gold underline">Ver carrinho</Link>);
  }

  const stockInfo = !size
    ? { icon: Ruler, cls: 'text-muted', text: 'Escolha um tamanho para ver a disponibilidade.' }
    : !variant || variant.quantity === 0
      ? { icon: XCircle, cls: 'text-rose-600', text: 'Esgotado nesta cor e tamanho.' }
      : variant.quantity <= 2
        ? { icon: AlertTriangle, cls: 'text-amber-700', text: variant.quantity === 1 ? 'Última unidade disponível!' : `Últimas ${variant.quantity} unidades!` }
        : { icon: CheckCircle2, cls: 'text-mint-dark', text: 'Disponível em estoque.' };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-4 sm:px-5 sm:pb-10">
      <nav className="text-sm text-muted" aria-label="Você está em">
        <Link to="/" className="hover:text-brand">Início</Link> / <Link to={`/categoria/${p.categorySlug}`} className="hover:text-brand">{p.categoryName}</Link>
      </nav>

      <div className="mt-3 grid gap-6 md:grid-cols-[1.05fr_1fr] md:gap-10">
        {/* Galeria */}
        <div className="md:sticky md:top-28 md:self-start">
          <div className="relative">
            <div ref={gal} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-[2rem]"
              onScroll={(e) => setImg(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
              {slides.map((im, i) => (
                <div key={im?.id ?? i} className="w-full shrink-0 snap-start">
                  <ProductImage image={im} product={p} hex={hex} thumb={false} eager={i === 0} variant={i} />
                </div>
              ))}
            </div>
            <button onClick={() => { toggleFavorite(p.id); toast(fav ? 'Removido dos favoritos' : 'Salvo nos favoritos'); }} aria-pressed={fav}
              aria-label={fav ? 'Remover dos favoritos' : 'Salvar nos favoritos'} className="absolute right-3 top-3 grid size-12 place-items-center rounded-full bg-white/90 text-brand shadow">
              <Heart className={cx('size-6', fav && 'fill-brand')} />
            </button>
            {p.discountPercent > 0 && <span className="absolute left-3 top-3 rounded-full bg-brand px-3 py-1 text-sm font-extrabold text-white">-{p.discountPercent}%</span>}
          </div>
          <div className="mt-3 flex gap-2">
            {slides.map((im, i) => (
              <button key={im?.id ?? i} onClick={() => goImg(i)} aria-label={`Foto ${i + 1}`} aria-current={i === img}
                className={cx('w-16 overflow-hidden rounded-2xl ring-2 transition sm:w-20', i === img ? 'ring-brand' : 'ring-transparent opacity-80')}>
                <ProductImage image={im} product={p} hex={hex} variant={i} />
              </button>
            ))}
          </div>
        </div>

        {/* Compra */}
        <div>
          <div className="flex flex-wrap gap-2">
            {p.isFeatured && <span className="rounded-full bg-mint/40 px-3 py-1 text-xs font-extrabold uppercase text-mint-dark">Novidade</span>}
            <span className="rounded-full bg-petal px-3 py-1 text-xs font-bold text-muted">{GENDER[p.gender]}</span>
          </div>
          <h1 className="mt-2 text-3xl sm:text-4xl">{p.name}</h1>
          <div className="mt-3"><Price product={p} size="lg" /></div>

          <div className="mt-6">
            <h2 className="mb-2 font-sans text-[15px] font-extrabold">Cor: <span className="font-semibold text-muted">{color}</span></h2>
            <div className="flex flex-wrap gap-2.5">
              {p.colors.map((c) => (
                <button key={c.name} onClick={() => { setColor(c.name); setImg(0); gal.current?.scrollTo({ left: 0 }); setWarn(''); if (size && qtyOf(size, c.name) === 0) setSize(null); }}
                  aria-label={`${c.name}${colorOut(c.name) ? ' (esgotada)' : ''}`} aria-pressed={color === c.name} title={c.name}
                  className={cx('relative grid size-12 place-items-center rounded-full border-2 bg-white transition', color === c.name ? 'border-brand ring-4 ring-brand/20' : 'border-line')}>
                  <span className="size-9 rounded-full ring-1 ring-black/10" style={{ background: c.hex }} />
                  {colorOut(c.name) && <span className="absolute h-0.5 w-9 rotate-45 bg-muted" />}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-sans text-[15px] font-extrabold">Tamanho{size && <span className="font-semibold text-muted">: {sizeLabel(size)}</span>}</h2>
              {sc && <button className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-brand underline underline-offset-4" onClick={() => setChart(true)}><Ruler className="size-4" />Tabela de medidas</button>}
            </div>
            <div className="flex flex-wrap gap-2">
              {p.sizes.map((s) => {
                const out = qtyOf(s) === 0;
                return (
                  <button key={s} disabled={out} onClick={() => { setSize(s); setQty(1); setWarn(''); }} aria-pressed={size === s} aria-label={`Tamanho ${sizeLabel(s)}${out ? ' esgotado' : ''}`}
                    className={cx('h-12 min-w-12 rounded-2xl border-2 px-3 font-extrabold transition',
                      size === s ? 'border-brand bg-brand text-white' : 'border-line bg-white hover:border-rose',
                      out && 'border-dashed bg-petal/60 text-muted/60 line-through hover:border-line')}>
                    {sizeLabel(s)}
                  </button>
                );
              })}
            </div>
            <p className={cx('mt-3 flex items-center gap-2 text-sm font-bold', stockInfo.cls)}><stockInfo.icon className="size-4" />{stockInfo.text}</p>
          </div>

          <div className="mt-6 flex items-center justify-between">
            <h2 className="font-sans text-[15px] font-extrabold">Quantidade</h2>
            <QtyStepper value={qty} onChange={setQty} max={Math.max(1, available)} />
          </div>

          {warn && <p className="mt-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700" role="alert">{warn}</p>}

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <button className="btn-primary" onClick={() => add(false)}><ShoppingBag className="size-5" />Adicionar ao carrinho</button>
            <button className="btn-outline" onClick={() => add(true)}>Comprar agora</button>
          </div>

          <div className="mt-6 space-y-3 rounded-3xl bg-white p-4 shadow-soft">
            <p className="flex gap-3 text-sm"><Truck className="size-5 shrink-0 text-mint-dark" /><span><b>Envio para todo o Brasil.</b> {settings?.shipping.mode === 'tabela' ? 'O frete é calculado no checkout pelo CEP.' : 'O frete é combinado pelo WhatsApp depois do pedido.'}</span></p>
            <p className="flex gap-3 text-sm"><Store className="size-5 shrink-0 text-mint-dark" /><span><b>Retire na loja</b> sem custo — Rua Castro Alves, 696, Floriano-PI.</span></p>
            <Link to="/entregas" className="inline-block text-sm font-bold text-brand underline underline-offset-4">Entregas e trocas</Link>
          </div>

          {settings?.store.whatsapp && (
            <a className="mt-4 inline-flex min-h-11 items-center gap-2 font-bold text-mint-dark" target="_blank" rel="noreferrer"
              href={whatsappLink(settings.store.whatsapp, `Olá! Tenho uma dúvida sobre ${p.name}${size ? ` (tam. ${size}, ${color})` : ''}.`)}>
              <MessageCircle className="size-5" />Tirar dúvida pelo WhatsApp
            </a>
          )}

          <div className="mt-6 border-t border-line pt-5">
            <h2 className="mb-2 text-xl">Descrição</h2>
            <p className="whitespace-pre-line text-ink/80">{p.description}</p>
          </div>
        </div>
      </div>

      {data.related.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-4 text-2xl">Você também pode gostar</h2>
          <ProductGrid products={data.related} />
        </section>
      )}

      <Modal open={chart} onClose={() => setChart(false)} title={sc?.title || 'Tabela de medidas'} size="lg">
        {sc && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-center text-sm">
                <thead><tr>{sc.head.map((h, i) => <th key={i} className="bg-petal px-2 py-2.5 font-extrabold first:rounded-l-xl last:rounded-r-xl">{h}</th>)}</tr></thead>
                <tbody>{sc.rows.map((r, i) => <tr key={i} className="border-b border-line">{r.map((c, j) => <td key={j} className="whitespace-nowrap px-2 py-2.5">{c}</td>)}</tr>)}</tbody>
              </table>
            </div>
            {sc.tip && <p className="mt-3 text-sm text-muted">{sc.tip}</p>}
            <p className="mt-2 text-xs text-muted">Medidas de referência. Na dúvida, fale com a loja pelo WhatsApp.</p>
          </>
        )}
      </Modal>

      {/* Barra de compra fixa no celular */}
      <div className="fixed inset-x-0 bottom-16 z-20 flex items-center justify-between gap-3 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:hidden">
        <Price product={p} />
        <button className="btn-primary btn-sm" onClick={() => add(false)}><ShoppingBag className="size-4" />Adicionar</button>
      </div>
    </div>
  );
}
