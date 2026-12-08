import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Store, Truck, QrCode, CreditCard, Handshake, MessageCircle, Lock } from 'lucide-react';
import { storeApi } from '../../services/api.js';
import { useStore } from '../../hooks/useStore.jsx';
import { Field, Alert, Spinner, cx } from '../../components/ui.jsx';
import { CartThumb } from './Cart.jsx';
import { brl, maskCep, maskPhone, onlyDigits, sizeLabel, UFS } from '../../lib/format.js';

const EMPTY = { name: '', phone: '', cep: '', state: '', city: '', district: '', street: '', number: '', complement: '', notes: '' };

export default function Checkout() {
  const { cart, subtotal, settings, clearCart, syncCart } = useStore();
  const nav = useNavigate();
  const [f, setF] = useState(EMPTY);
  const [method, setMethod] = useState('retirada');
  const [payment, setPayment] = useState('pix');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [ship, setShip] = useState(null);
  const placed = useRef(false);
  const cepDigits = onlyDigits(f.cep);

  useEffect(() => { document.title = 'Finalizar pedido · Diva Baby'; }, []);

  // Frete (estrutura configurável) e, se ligada no painel, consulta automática do CEP
  useEffect(() => {
    if (method !== 'envio' || cepDigits.length !== 8) { setShip(null); return; }
    let alive = true;
    storeApi.quoteShipping(cepDigits, subtotal).then((q) => alive && setShip(q)).catch((e) => alive && setShip({ error: e.message }));
    if (settings?.integrations.cepLookup) {
      storeApi.lookupCep(cepDigits).then((a) => alive && setF((x) => ({
        ...x, street: x.street || a.street || '', district: x.district || a.district || '', city: a.city || x.city, state: a.state || x.state,
      }))).catch(() => {});
    }
    return () => { alive = false; };
  }, [cepDigits, method, subtotal, settings]);

  if (!cart.length && !placed.current) return <Navigate to="/carrinho" replace />;

  const set = (k) => (e) => {
    let v = e.target.value;
    if (k === 'phone') v = maskPhone(v);
    if (k === 'cep') v = maskCep(v);
    setF((x) => ({ ...x, [k]: v }));
    setErrors((x) => ({ ...x, [k]: undefined }));
  };

  function validate() {
    const e = {};
    if (f.name.trim().split(/\s+/).length < 2) e.name = 'Informe nome e sobrenome';
    if (onlyDigits(f.phone).length < 10) e.phone = 'Telefone com DDD';
    if (method === 'envio') {
      if (cepDigits.length !== 8) e.cep = 'CEP com 8 números';
      if (!UFS.includes(f.state)) e.state = 'Escolha o estado';
      if (f.city.trim().length < 2) e.city = 'Informe a cidade';
      if (f.district.trim().length < 2) e.district = 'Informe o bairro';
      if (f.street.trim().length < 3) e.street = 'Informe a rua';
      if (!f.number.trim()) e.number = 'Informe o número';
    }
    if (!consent) e.consent = 'Para continuar, aceite a política de privacidade';
    setErrors(e);
    return !Object.keys(e).length;
  }

  async function submit(ev) {
    ev.preventDefault();
    setMsg('');
    if (!validate()) { setMsg('Confira os campos destacados.'); return; }
    setBusy(true);
    try {
      const res = await storeApi.createOrder({
        customer: { name: f.name, phone: f.phone },
        delivery: {
          method,
          address: method === 'envio'
            ? { cep: f.cep, state: f.state, city: f.city, district: f.district, street: f.street, number: f.number, complement: f.complement }
            : undefined,
        },
        payment,
        items: cart.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
        notes: f.notes,
        consent: true,
      });
      try { sessionStorage.setItem(`pedido_${res.number}`, JSON.stringify(res)); } catch { /* ok */ }
      placed.current = true;
      nav(`/pedido/${res.number}`, { replace: true, state: { ...res, fresh: true } });
      clearCart();
    } catch (e) {
      setMsg(e.message);
      if (e.status === 409 && Array.isArray(e.details)) {
        // estoque mudou: ajusta o carrinho e mostra o que aconteceu
        const r = await storeApi.validateCart(cart.map((i) => ({ variantId: i.variantId, quantity: i.quantity }))).catch(() => null);
        if (r) syncCart(r.lines, r.problems);
      }
    } finally {
      setBusy(false);
    }
  }

  const shippingText = method === 'retirada' ? 'Grátis (retirada)'
    : ship?.error ? '—' : !ship ? 'Informe o CEP' : ship.cents == null ? 'A combinar' : ship.cents === 0 ? 'Grátis' : brl(ship.cents);
  const total = subtotal + (method === 'envio' && ship?.cents ? ship.cents : 0);
  const pay = settings?.payments || { pix: true, cartao: true, combinar: true };
  const Opt = ({ on, onClick, icon: Icon, title, text }) => (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={cx('flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition', on ? 'border-brand bg-petal' : 'border-line bg-white hover:border-rose')}>
      <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', on ? 'bg-brand text-white' : 'bg-petal text-brand')}><Icon className="size-5" /></span>
      <span><b className="block leading-tight">{title}</b>{text && <span className="text-sm text-muted">{text}</span>}</span>
    </button>
  );

  return (
    <form onSubmit={submit} noValidate className="mx-auto max-w-6xl px-4 pt-6 sm:px-5">
      <h1 className="text-3xl">Finalizar pedido</h1>
      <div className="mt-5 grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:items-start">
        <div className="space-y-5">
          <section className="card p-5">
            <h2 className="mb-4 text-xl">1. Seus dados</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nome completo" error={errors.name}><input className="input" value={f.name} onChange={set('name')} autoComplete="name" maxLength={80} /></Field>
              <Field label="Telefone / WhatsApp" error={errors.phone}><input className="input" value={f.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" placeholder="(89) 9____-____" /></Field>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="mb-4 text-xl">2. Entrega</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Opt on={method === 'retirada'} onClick={() => setMethod('retirada')} icon={Store} title="Retirar na loja — Floriano" text="Rua Castro Alves, 696 · sem custo" />
              <Opt on={method === 'envio'} onClick={() => setMethod('envio')} icon={Truck} title="Envio para o endereço" text="Para todo o Brasil" />
            </div>
            {method === 'envio' && (
              <div className="mt-5 grid gap-4 sm:grid-cols-6">
                <Field className="sm:col-span-2" label="CEP" error={errors.cep}><input className="input" value={f.cep} onChange={set('cep')} inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" /></Field>
                <Field className="sm:col-span-1" label="Estado" error={errors.state}>
                  <select className="input px-3" value={f.state} onChange={set('state')} autoComplete="address-level1"><option value="">UF</option>{UFS.map((u) => <option key={u}>{u}</option>)}</select>
                </Field>
                <Field className="sm:col-span-3" label="Cidade" error={errors.city}><input className="input" value={f.city} onChange={set('city')} autoComplete="address-level2" /></Field>
                <Field className="sm:col-span-3" label="Bairro" error={errors.district}><input className="input" value={f.district} onChange={set('district')} /></Field>
                <Field className="sm:col-span-3" label="Rua" error={errors.street}><input className="input" value={f.street} onChange={set('street')} autoComplete="address-line1" /></Field>
                <Field className="sm:col-span-2" label="Número" error={errors.number}><input className="input" value={f.number} onChange={set('number')} inputMode="numeric" /></Field>
                <Field className="sm:col-span-4" label="Complemento (opcional)"><input className="input" value={f.complement} onChange={set('complement')} autoComplete="address-line2" /></Field>
                {ship && (
                  <div className="sm:col-span-6">
                    {ship.error ? <Alert type="error">{ship.error}</Alert> : <Alert type="info">{ship.label}{ship.cents ? `: ${brl(ship.cents)}` : ''}</Alert>}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="card p-5">
            <h2 className="mb-4 text-xl">3. Pagamento</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {pay.pix && <Opt on={payment === 'pix'} onClick={() => setPayment('pix')} icon={QrCode} title="Pix" />}
              {pay.cartao && <Opt on={payment === 'cartao'} onClick={() => setPayment('cartao')} icon={CreditCard} title="Cartão" />}
              {pay.combinar && <Opt on={payment === 'combinar'} onClick={() => setPayment('combinar')} icon={Handshake} title="Combinar" />}
            </div>
            <p className="mt-3 flex gap-2 text-sm text-muted"><Lock className="size-4 shrink-0" />{settings?.payments.note}</p>
            <Field className="mt-4" label="Observações (opcional)"><textarea className="input min-h-20 py-3" value={f.notes} onChange={set('notes')} maxLength={500} placeholder="Ex.: é para presente" /></Field>
          </section>
        </div>

        <aside className="card p-5 lg:sticky lg:top-28">
          <h2 className="text-xl">Resumo do pedido</h2>
          <ul className="mt-3 space-y-3">
            {cart.map((i) => (
              <li key={i.variantId} className="flex gap-3">
                <CartThumb item={i} className="w-12" />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-bold leading-snug">{i.quantity}× {i.name}</p>
                  <p className="text-muted">Tam. {sizeLabel(i.size)} · {i.color}</p>
                </div>
                <b className="whitespace-nowrap text-sm">{brl(i.priceCents * i.quantity)}</b>
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-1 border-t border-line pt-3 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><span>{brl(subtotal)}</span></div>
            <div className="flex justify-between"><span>Entrega</span><span>{shippingText}</span></div>
          </div>
          <div className="mt-3 flex justify-between border-t border-dashed border-line pt-3 text-lg"><b>Total</b><b className="text-brand">{brl(total)}{method === 'envio' && ship?.cents == null ? ' + frete' : ''}</b></div>

          <label className={cx('mt-4 flex gap-3 text-sm', errors.consent && 'text-rose-700')}>
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--c-primary)]" checked={consent} onChange={(e) => { setConsent(e.target.checked); setErrors((x) => ({ ...x, consent: undefined })); }} />
            <span>Concordo com o uso dos meus dados para processar e entregar este pedido, conforme a <Link to="/privacidade" target="_blank" className="font-bold underline">política de privacidade</Link>.</span>
          </label>
          {errors.consent && <p className="mt-1 text-xs font-bold text-rose-600">{errors.consent}</p>}
          {msg && <Alert type="error" className="mt-4">{msg}</Alert>}
          <button className="btn mt-5 w-full bg-[#25D366] text-white shadow-lg shadow-emerald-600/20" disabled={busy}>
            {busy ? <Spinner /> : <MessageCircle className="size-5" />}{busy ? 'Enviando…' : 'Finalizar e enviar pelo WhatsApp'}
          </button>
          <p className="mt-2 text-center text-xs text-muted">O pedido é registrado e abrimos o WhatsApp da loja com tudo preenchido.</p>
        </aside>
      </div>
    </form>
  );
}
