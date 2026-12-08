import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { cached } from '../lib/api.js';
import { useCart, useSettings } from '../lib/store.jsx';
import ProductImage from '../components/ProductImage.jsx';
import { Price } from '../components/ProductCard.jsx';
import { SIZE_CHARTS } from '../lib/sizeCharts.js';
import { whatsappUrl } from '../lib/format.js';
import { IconRuler, IconWhats } from '../components/Icons.jsx';

export default function Product() {
  const { slug } = useParams();
  const nav = useNavigate();
  const { settings } = useSettings();
  const cart = useCart();
  const [p, setP] = useState(null);
  const [err, setErr] = useState('');
  const [color, setColor] = useState(null);
  const [size, setSize] = useState(null);
  const [qty, setQty] = useState(1);
  const [img, setImg] = useState(0);
  const [chart, setChart] = useState(false);
  const [warn, setWarn] = useState('');

  useEffect(() => {
    setP(null);
    setErr('');
    cached(`/products/${slug}`)
      .then((data) => {
        setP(data);
        const firstAvailable = data.colors.find((c) => data.stock.some((s) => s.color === c.name && s.qty > 0));
        setColor(firstAvailable || data.colors[0]);
        setSize(data.sizes.length === 1 ? data.sizes[0] : null);
        setQty(1);
        setImg(0);
        document.title = `${data.name} · ${settings?.store.name || 'Diva Baby'}`;
      })
      .catch(() => setErr('Produto não encontrado.'));
  }, [slug, settings]);

  const stockFor = useMemo(() => {
    const m = new Map();
    p?.stock.forEach((s) => m.set(`${s.size}|${s.color}`, s.qty));
    return (sz, cl) => m.get(`${sz}|${cl}`) ?? 0;
  }, [p]);

  if (err) return <div className="container section empty"><p>{err}</p><Link className="btn" to="/">Voltar para a loja</Link></div>;
  if (!p) return <div className="container section"><div className="product-skel skeleton" /></div>;

  const available = size && color ? stockFor(size, color.name) : 0;
  const gallery = p.images.length ? p.images.map((_, i) => i) : [0, 1, 2];
  const sizeChart = SIZE_CHARTS[p.categoryKind];
  const colorSoldOut = (c) => p.sizes.every((s) => stockFor(s, c.name) === 0);

  const add = (goToCart) => {
    if (!size) return setWarn('Escolha o tamanho 😉');
    if (available < 1) return setWarn('Este tamanho está esgotado nesta cor.');
    setWarn('');
    cart.add({
      productId: p.id,
      slug: p.slug,
      name: p.name,
      categorySlug: p.categorySlug,
      size,
      color: color.name,
      colorHex: color.hex,
      image: p.images[0] || null,
      priceCents: p.finalPriceCents,
      qty: Math.min(qty, available),
      maxQty: available,
    });
    if (goToCart) nav('/carrinho');
  };

  return (
    <div className="container product">
      <nav className="crumbs">
        <Link to="/">Início</Link> / <Link to={`/categoria/${p.categorySlug}`}>{p.categoryName}</Link>
      </nav>
      <div className="product-grid">
        <div className="gallery">
          <div className="gallery-main">
            <ProductImage product={p} index={img} color={color} />
          </div>
          <div className="thumbs">
            {gallery.map((i) => (
              <button key={i} className={i === img ? 'on' : ''} onClick={() => setImg(i)} aria-label={`Foto ${i + 1}`}>
                <ProductImage product={p} index={i} color={color} />
              </button>
            ))}
          </div>
        </div>

        <div className="buybox">
          {p.isNew && <span className="tag tag-new">Novidade</span>}
          <h1>{p.name}</h1>
          <Price product={p} big />

          <div className="opt">
            <h4>Cor: <span>{color?.name}</span></h4>
            <div className="chips">
              {p.colors.map((c) => (
                <button
                  key={c.name}
                  className={`color-btn ${color?.name === c.name ? 'on' : ''} ${colorSoldOut(c) ? 'out' : ''}`}
                  onClick={() => { setColor(c); setWarn(''); if (size && stockFor(size, c.name) === 0) setSize(null); }}
                  aria-label={`${c.name}${colorSoldOut(c) ? ' (esgotada)' : ''}`}
                  title={c.name}
                >
                  <span style={{ background: c.hex }} />
                </button>
              ))}
            </div>
          </div>

          <div className="opt">
            <div className="opt-head">
              <h4>Tamanho{size ? <>: <span>{size === 'U' ? 'Único' : size}</span></> : ''}</h4>
              {sizeChart && (
                <button className="btn-link" onClick={() => setChart(true)}>
                  <IconRuler width={16} height={16} /> Tabela de medidas
                </button>
              )}
            </div>
            <div className="chips">
              {p.sizes.map((s) => {
                const q = stockFor(s, color?.name);
                return (
                  <button
                    key={s}
                    className={`size-btn ${size === s ? 'on' : ''}`}
                    disabled={q === 0}
                    onClick={() => { setSize(s); setQty(1); setWarn(''); }}
                    aria-label={`Tamanho ${s}${q === 0 ? ' esgotado' : ''}`}
                  >
                    {s === 'U' ? 'Único' : s}
                  </button>
                );
              })}
            </div>
            {size && available > 0 && available <= 2 && <p className="hint hint-warn">Últimas {available === 1 ? 'unidade' : `${available} unidades`}!</p>}
          </div>

          <div className="opt qty-row">
            <h4>Quantidade</h4>
            <div className="qty">
              <button onClick={() => setQty((v) => Math.max(1, v - 1))} aria-label="Diminuir">−</button>
              <span>{qty}</span>
              <button onClick={() => setQty((v) => Math.min(v + 1, available || 1))} disabled={!size || qty >= available} aria-label="Aumentar">+</button>
            </div>
          </div>

          {warn && <p className="hint hint-err" role="alert">{warn}</p>}

          <div className="buy-actions">
            <button className="btn btn-block" onClick={() => add(false)}>Adicionar ao carrinho</button>
            <button className="btn btn-outline btn-block" onClick={() => add(true)}>Comprar agora</button>
          </div>

          {settings?.store.whatsapp && (
            <a className="ask-wa" target="_blank" rel="noreferrer"
              href={whatsappUrl(settings.store.whatsapp, `Olá! Tenho uma dúvida sobre o produto ${p.name}${size ? ` (tam. ${size})` : ''}.`)}>
              <IconWhats width={20} height={20} /> Ficou com dúvida? Fale com a loja
            </a>
          )}

          <div className="desc">
            <h4>Sobre a peça</h4>
            <p>{p.description}</p>
          </div>
        </div>
      </div>

      {chart && sizeChart && (
        <div className="modal-bg" onClick={() => setChart(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Tabela de medidas" onClick={(e) => e.stopPropagation()}>
            <h3>{sizeChart.title}</h3>
            <div className="table-wrap">
              <table className="size-table">
                <thead><tr>{sizeChart.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
                <tbody>{sizeChart.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
              </table>
            </div>
            {sizeChart.tip && <p className="hint">{sizeChart.tip}</p>}
            <p className="hint">Medidas de referência. Em caso de dúvida, chame a gente no WhatsApp.</p>
            <button className="btn btn-block" onClick={() => setChart(false)}>Fechar</button>
          </div>
        </div>
      )}

      <div className="sticky-buy">
        <Price product={p} />
        <button className="btn" onClick={() => add(false)}>Adicionar</button>
      </div>
    </div>
  );
}
