import { Link } from 'react-router-dom';
import ProductImage from './ProductImage.jsx';
import { brl } from '../lib/format.js';

export function Price({ product, big }) {
  const promo = product.promoPriceCents != null;
  return (
    <div className={`price ${big ? 'price-big' : ''}`}>
      {promo && <s>{brl(product.priceCents)}</s>}
      <strong>{brl(product.finalPriceCents)}</strong>
    </div>
  );
}

export default function ProductCard({ product }) {
  const off = product.promoPriceCents != null
    ? Math.round((1 - product.promoPriceCents / product.priceCents) * 100)
    : 0;
  const soldOut = product.totalStock === 0;
  return (
    <Link to={`/produto/${product.slug}`} className={`pcard ${soldOut ? 'is-out' : ''}`}>
      <div className="pcard-img">
        <ProductImage product={product} />
        <div className="tags">
          {product.isNew && <span className="tag tag-new">Novidade</span>}
          {off > 0 && <span className="tag tag-off">-{off}%</span>}
          {soldOut && <span className="tag tag-out">Esgotado</span>}
        </div>
      </div>
      <div className="pcard-body">
        <h3>{product.name}</h3>
        <div className="dots" aria-label={`Cores: ${product.colors.map((c) => c.name).join(', ')}`}>
          {product.colors.map((c) => (
            <span key={c.name} style={{ background: c.hex }} title={c.name} />
          ))}
        </div>
        <Price product={product} />
      </div>
    </Link>
  );
}

export function ProductGrid({ products, loading }) {
  if (loading) {
    return (
      <div className="grid">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="pcard skeleton" />
        ))}
      </div>
    );
  }
  return (
    <div className="grid">
      {products.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}
