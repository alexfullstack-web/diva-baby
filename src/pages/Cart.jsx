import { Link, useNavigate } from 'react-router-dom';
import { useCart, useSettings } from '../lib/store.jsx';
import { brl } from '../lib/format.js';
import { Placeholder } from '../components/ProductImage.jsx';
import { IconTrash } from '../components/Icons.jsx';

export function CartThumb({ item }) {
  return (
    <div className="pimg cart-thumb">
      {item.image ? <img src={item.image} alt="" /> : <Placeholder category={item.categorySlug} color={item.colorHex} />}
    </div>
  );
}

export default function Cart() {
  const { items, subtotal, update, remove, key } = useCart();
  const { settings } = useSettings();
  const nav = useNavigate();
  const free = settings?.shipping.freeAbove || 0;

  if (!items.length) {
    return (
      <div className="container section empty">
        <div className="empty-emoji">🛍️</div>
        <h1>Seu carrinho está vazio</h1>
        <p>Que tal dar uma olhadinha nas novidades?</p>
        <Link to="/produtos?tag=novidades" className="btn">Ver novidades</Link>
      </div>
    );
  }

  return (
    <div className="container section cart">
      <h1>Meu carrinho</h1>
      <ul className="cart-list">
        {items.map((i) => {
          const k = key(i);
          return (
            <li key={k} className="cart-item">
              <Link to={`/produto/${i.slug}`}><CartThumb item={i} /></Link>
              <div className="cart-info">
                <Link to={`/produto/${i.slug}`} className="cart-name">{i.name}</Link>
                <span className="muted">Tam. {i.size === 'U' ? 'Único' : i.size} · {i.color}</span>
                <div className="cart-row">
                  <div className="qty qty-sm">
                    <button onClick={() => update(k, i.qty - 1)} disabled={i.qty <= 1} aria-label="Diminuir">−</button>
                    <span>{i.qty}</span>
                    <button onClick={() => update(k, i.qty + 1)} disabled={i.qty >= (i.maxQty ?? 20)} aria-label="Aumentar">+</button>
                  </div>
                  <strong>{brl(i.priceCents * i.qty)}</strong>
                </div>
              </div>
              <button className="icon-btn remove" onClick={() => remove(k)} aria-label={`Remover ${i.name}`}>
                <IconTrash width={18} />
              </button>
            </li>
          );
        })}
      </ul>

      <div className="summary card">
        {free > 0 && (
          <p className={`free-ship ${subtotal >= free ? 'ok' : ''}`}>
            {subtotal >= free
              ? '🎉 Você ganhou frete grátis para envio!'
              : `Faltam ${brl(free - subtotal)} para ganhar frete grátis`}
          </p>
        )}
        <div className="sum-row"><span>Subtotal</span><strong>{brl(subtotal)}</strong></div>
        <p className="muted small">O frete é calculado na próxima etapa. Retirada na loja não tem custo.</p>
        <button className="btn btn-block" onClick={() => nav('/finalizar')}>Finalizar pedido</button>
        <Link to="/" className="btn-link center">Continuar comprando</Link>
      </div>
    </div>
  );
}
