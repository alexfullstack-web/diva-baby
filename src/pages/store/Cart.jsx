import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, Trash2, ArrowRight, ShieldCheck } from 'lucide-react';
import { storeApi } from '../../services/api.js';
import { useStore } from '../../hooks/useStore.jsx';
import { QtyStepper, EmptyState, Alert, Spinner } from '../../components/ui.jsx';
import { Illustration } from '../../components/store/ProductImage.jsx';
import { brl, sizeLabel } from '../../lib/format.js';

export function CartThumb({ item, className = 'w-20' }) {
  return (
    <div className={`${className} aspect-[4/5] shrink-0 overflow-hidden rounded-2xl bg-petal`}>
      {item.image ? <img src={item.image} alt="" loading="lazy" className="size-full object-cover" /> : <Illustration category={item.categorySlug} hex={item.colorHex} label={item.name} />}
    </div>
  );
}

/** Confere estoque e preço na API (simulada na demo) e ajusta o carrinho. Devolve true se está tudo certo. */
export function useCartCheck() {
  const { cart, syncCart } = useStore();
  const [problems, setProblems] = useState([]);
  const [checking, setChecking] = useState(false);
  const check = async () => {
    if (!cart.length) return false;
    setChecking(true);
    try {
      const r = await storeApi.validateCart(cart.map((i) => ({ variantId: i.variantId, quantity: i.quantity })));
      syncCart(r.lines, r.problems);
      setProblems(r.problems);
      return r.ok;
    } catch (e) {
      setProblems([{ message: e.message }]);
      return false;
    } finally {
      setChecking(false);
    }
  };
  return { problems, checking, check };
}

export default function Cart() {
  const { cart, subtotal, setQty, removeFromCart } = useStore();
  const { problems, checking, check } = useCartCheck();
  const nav = useNavigate();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { document.title = 'Carrinho · Diva Baby'; if (cart.length) check(); }, []);

  if (!cart.length) {
    return <EmptyState icon={ShoppingBag} title="Seu carrinho está vazio" text="Que tal dar uma olhadinha nas novidades?"
      action={<Link to="/loja?tag=novidades" className="btn-primary">Ver novidades</Link>} />;
  }

  const finish = async () => { if (await check()) nav('/checkout'); };

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-5">
      <h1 className="text-3xl">Meu carrinho</h1>
      {problems.length > 0 && (
        <Alert type="warning" className="mt-4">
          Atualizamos seu carrinho com o estoque atual:
          <ul className="mt-1 list-disc pl-5 font-normal">{problems.map((p, i) => <li key={i}>{p.message}</li>)}</ul>
        </Alert>
      )}
      <div className="mt-5 grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:items-start">
        <ul className="divide-y divide-line rounded-3xl bg-white px-4 shadow-soft">
          {cart.map((i) => (
            <li key={i.variantId} className="flex gap-3 py-4">
              <Link to={`/produto/${i.slug}`}><CartThumb item={i} /></Link>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start justify-between gap-2">
                  <Link to={`/produto/${i.slug}`} className="font-bold leading-snug hover:text-brand">{i.name}</Link>
                  <button className="-mr-2 -mt-1 grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-petal hover:text-rose-600" onClick={() => removeFromCart(i.variantId)} aria-label={`Remover ${i.name}`}>
                    <Trash2 className="size-5" />
                  </button>
                </div>
                <p className="text-sm text-muted">
                  Tamanho {sizeLabel(i.size)} · <span className="inline-flex items-center gap-1"><span className="size-3 rounded-full ring-1 ring-black/10" style={{ background: i.colorHex }} />{i.color}</span>
                </p>
                <p className="text-sm text-muted">Unitário: {brl(i.priceCents)}</p>
                <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                  <QtyStepper small value={i.quantity} max={i.maxQty || 20} onChange={(q) => setQty(i.variantId, q)} />
                  <strong className="whitespace-nowrap">{brl(i.priceCents * i.quantity)}</strong>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <aside className="rounded-3xl bg-white p-5 shadow-soft lg:sticky lg:top-28">
          <h2 className="text-xl">Resumo</h2>
          <div className="mt-3 flex justify-between"><span>Subtotal ({cart.reduce((s, i) => s + i.quantity, 0)} itens)</span><b>{brl(subtotal)}</b></div>
          <div className="mt-1 flex justify-between text-sm text-muted"><span>Entrega</span><span>calculada no próximo passo</span></div>
          <div className="mt-3 flex justify-between border-t border-dashed border-line pt-3 text-lg"><span className="font-bold">Total</span><b className="text-brand">{brl(subtotal)}</b></div>
          <button className="btn-primary mt-5 w-full" onClick={finish} disabled={checking}>
            {checking ? <Spinner /> : null}Finalizar compra<ArrowRight className="size-5" />
          </button>
          <Link to="/loja" className="mt-3 block text-center text-sm font-bold text-brand">Continuar comprando</Link>
          <p className="mt-4 flex gap-2 text-xs text-muted"><ShieldCheck className="size-4 shrink-0 text-mint-dark" />Conferimos o estoque antes de finalizar. Nenhum valor é cobrado no site.</p>
        </aside>
      </div>
    </div>
  );
}
