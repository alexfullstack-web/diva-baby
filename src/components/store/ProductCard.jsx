import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import ProductImage from './ProductImage.jsx';
import { Price, Skeleton, cx } from '../ui.jsx';
import { useStore } from '../../hooks/useStore.jsx';

export default function ProductCard({ product }) {
  const { isFavorite, toggleFavorite, toast } = useStore();
  const fav = isFavorite(product.id);
  const soldOut = product.stock === 0;
  return (
    <article className={cx('group relative flex flex-col overflow-hidden rounded-3xl bg-white shadow-soft transition hover:-translate-y-0.5 hover:shadow-lg', soldOut && 'opacity-70')}>
      <Link to={`/produto/${product.slug}`} className="block" aria-label={product.name}>
        <ProductImage image={product.cover} product={product} className="transition duration-500 group-hover:scale-[1.02]" />
      </Link>
      <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-col items-start gap-1">
        {product.isFeatured && <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide text-mint-dark">Novidade</span>}
        {product.discountPercent > 0 && <span className="rounded-full bg-brand px-2.5 py-1 text-[11px] font-extrabold text-white">-{product.discountPercent}%</span>}
        {soldOut && <span className="rounded-full bg-ink/80 px-2.5 py-1 text-[11px] font-extrabold text-white">Esgotado</span>}
      </div>
      <button
        type="button"
        onClick={() => { toggleFavorite(product.id); toast(fav ? 'Removido dos favoritos' : 'Salvo nos favoritos'); }}
        className="absolute right-2 top-2 grid size-10 place-items-center rounded-full bg-white/90 text-brand shadow-sm backdrop-blur transition hover:scale-105"
        aria-label={fav ? `Remover ${product.name} dos favoritos` : `Favoritar ${product.name}`} aria-pressed={fav}>
        <Heart className={cx('size-5', fav && 'fill-brand')} />
      </button>
      <Link to={`/produto/${product.slug}`} className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
        <h3 className="line-clamp-2 font-sans text-[15px] font-bold leading-snug">{product.name}</h3>
        <div className="flex gap-1" aria-label={`Cores: ${product.colors.map((c) => c.name).join(', ')}`}>
          {product.colors.map((c) => <span key={c.name} title={c.name} className="size-3.5 rounded-full ring-1 ring-black/10" style={{ background: c.hex }} />)}
        </div>
        <div className="mt-auto"><Price product={product} /></div>
      </Link>
    </article>
  );
}

export function ProductGrid({ products, loading, count = 4 }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
      {loading
        ? Array.from({ length: count }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-3xl bg-white shadow-soft">
            <Skeleton className="aspect-[4/5] rounded-none" />
            <div className="space-y-2 p-4"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-4 w-1/3" /></div>
          </div>
        ))
        : products.map((p) => <ProductCard key={p.id} product={p} />)}
    </div>
  );
}
