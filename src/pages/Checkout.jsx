import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useCart, useSettings } from '../lib/store.jsx';
import { brl, maskCep, maskPhone, onlyDigits } from '../lib/format.js';
import { IconStore, IconTruck } from '../components/Icons.jsx';

const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');

export default function Checkout() {
  const cart = useCart();
  const { settings } = useSettings();
  const nav = useNavigate();
  const [form, setForm] = useState({
    name: '', phone: '', email: '',
    cep: '', street: '', number: '', complement: '', district: '', city: '', state: '',
    notes: '',
  });
  const [method, setMethod] = useState('retirada');
  const [payment, setPayment] = useState('pix');
  const [consent, setConsent] = useState(false);
  const [ship, setShip] = useState(null);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const placed = useRef(false); // evita voltar ao carrinho vazio logo após finalizar

  const set = (k) => (e) => {
    let v = e.target.value;
    if (k === 'phone') v = maskPhone(v);
    if (k === 'cep') v = maskCep(v);
    if (k === 'state') v = v.toUpperCase().slice(0, 2);
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  // Busca o endereço pelo CEP (ViaCEP) e calcula o frete
  const cepDigits = onlyDigits(form.cep);
  useEffect(() => {
    if (method !== 'envio' || cepDigits.length !== 8) {
      setShip(null);
      return;
    }
    let alive = true;
    setCepLoading(true);
    fetch(`https://viacep.com.br/ws/${cepDigits}/json/`)
      .then((r) => r.json())
      .then((d) => {
        if (!alive || d.erro) return;
        setForm((f) => ({
          ...f,
          street: f.street || d.logradouro || '',
          district: f.district || d.bairro || '',
          city: d.localidade || f.city,
          state: d.uf || f.state,
        }));
      })
      .catch(() => {})
      .finally(() => alive && setCepLoading(false));
    api('/shipping/quote', { method: 'POST', body: { cep: cepDigits, subtotalCents: cart.subtotal } })
      .then((q) => alive && setShip(q))
      .catch((e) => alive && setShip({ error: e.message }));
    return () => { alive = false; };
  }, [cepDigits, method, cart.subtotal]);

  if (!cart.items.length && !placed.current) return <Navigate to="/carrinho" replace />;

  const shipCents = method === 'envio' ? ship?.cents : 0;
  const total = cart.subtotal + (shipCents || 0);
  const pay = settings?.payments || { pix: true, cartao: true, combinar: true };

  function validate() {
    const e = {};
    if (form.name.trim().length < 3) e.name = 'Informe seu nome completo';
    const ph = onlyDigits(form.phone);
    if (ph.length < 10) e.phone = 'Telefone com DDD';
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) e.email = 'E-mail inválido';
    if (method === 'envio') {
      if (cepDigits.length !== 8) e.cep = 'CEP com 8 números';
      if (!form.street.trim()) e.street = 'Informe a rua';
      if (!form.number.trim()) e.number = 'Nº';
      if (!form.district.trim()) e.district = 'Informe o bairro';
      if (!form.city.trim()) e.city = 'Informe a cidade';
      if (!UFS.includes(form.state)) e.state = 'UF';
    }
    if (!consent) e.consent = 'Para continuar, aceite a política de privacidade';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit(ev) {
    ev.preventDefault();
    setMsg('');
    if (!validate()) {
      setMsg('Confira os campos destacados.');
      return;
    }
    setSending(true);
    try {
      const res = await api('/orders', {
        method: 'POST',
        body: {
          customer: { name: form.name, phone: form.phone, email: form.email },
          delivery: {
            method,
            address: method === 'envio' ? {
              cep: form.cep, street: form.street, number: form.number, complement: form.complement,
              district: form.district, city: form.city, state: form.state,
            } : undefined,
          },
          payment,
          items: cart.items.map((i) => ({ productId: i.productId, size: i.size, color: i.color, qty: i.qty })),
          notes: form.notes,
          consent: true,
        },
      });
      try { sessionStorage.setItem(`order_${res.code}`, JSON.stringify(res)); } catch { /* ok */ }
      placed.current = true;
      nav(`/pedido/${res.code}`, { state: res, replace: true });
      cart.clear();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setSending(false);
    }
  }

  const F = ({ k, label, ...props }) => (
    <label className={`field ${errors[k] ? 'has-err' : ''}`}>
      <span>{label}</span>
      <input value={form[k]} onChange={set(k)} {...props} />
      {errors[k] && <em>{errors[k]}</em>}
    </label>
  );

  return (
    <form className="container section checkout" onSubmit={submit} noValidate>
      <h1>Finalizar pedido</h1>

      <section className="card">
        <h2>1. Seus dados</h2>
        {F({ k: 'name', label: 'Nome completo', autoComplete: 'name' })}
        {F({ k: 'phone', label: 'WhatsApp (com DDD)', inputMode: 'tel', autoComplete: 'tel', placeholder: '(89) 9____-____' })}
        {F({ k: 'email', label: 'E-mail (opcional)', type: 'email', autoComplete: 'email' })}
      </section>

      <section className="card">
        <h2>2. Entrega</h2>
        <div className="radio-cards">
          <label className={`radio-card ${method === 'retirada' ? 'on' : ''}`}>
            <input type="radio" name="m" checked={method === 'retirada'} onChange={() => setMethod('retirada')} />
            <IconStore />
            <span><b>Retirar na loja (Floriano)</b><small>{settings?.store.address.street} · sem custo</small></span>
          </label>
          <label className={`radio-card ${method === 'envio' ? 'on' : ''}`}>
            <input type="radio" name="m" checked={method === 'envio'} onChange={() => setMethod('envio')} />
            <IconTruck />
            <span><b>Envio</b><small>Para todo o Brasil</small></span>
          </label>
        </div>

        {method === 'envio' && (
          <div className="addr">
            <div className="row-2">
              {F({ k: 'cep', label: 'CEP', inputMode: 'numeric', autoComplete: 'postal-code', placeholder: '00000-000' })}
              <div className="ship-quote">
                {cepLoading && <span className="muted small">Buscando…</span>}
                {ship?.error && <span className="hint-err small">{ship.error}</span>}
                {ship && !ship.error && (
                  <span className="small"><b>{ship.cents == null ? 'A combinar' : ship.cents === 0 ? 'Grátis' : brl(ship.cents)}</b><br />{ship.label}</span>
                )}
              </div>
            </div>
            {F({ k: 'street', label: 'Rua', autoComplete: 'address-line1' })}
            <div className="row-2">
              {F({ k: 'number', label: 'Número', inputMode: 'numeric' })}
              {F({ k: 'complement', label: 'Complemento' })}
            </div>
            {F({ k: 'district', label: 'Bairro' })}
            <div className="row-2 row-city">
              {F({ k: 'city', label: 'Cidade', autoComplete: 'address-level2' })}
              {F({ k: 'state', label: 'UF', autoComplete: 'address-level1' })}
            </div>
          </div>
        )}
      </section>

      <section className="card">
        <h2>3. Pagamento</h2>
        <div className="chips">
          {pay.pix && <button type="button" className={`chip ${payment === 'pix' ? 'on' : ''}`} onClick={() => setPayment('pix')}>Pix</button>}
          {pay.cartao && <button type="button" className={`chip ${payment === 'cartao' ? 'on' : ''}`} onClick={() => setPayment('cartao')}>Cartão</button>}
          {pay.combinar && <button type="button" className={`chip ${payment === 'combinar' ? 'on' : ''}`} onClick={() => setPayment('combinar')}>Combinar com a loja</button>}
        </div>
        <p className="muted small">
          {payment === 'pix' && (settings?.payments.pixKeyHint || 'Enviamos a chave Pix pelo WhatsApp.')}
          {payment === 'cartao' && 'Enviamos o link de pagamento ou você paga na maquininha ao retirar.'}
          {payment === 'combinar' && 'A loja combina a forma de pagamento com você pelo WhatsApp.'}
        </p>
        <label className="field">
          <span>Observações (opcional)</span>
          <textarea rows={2} value={form.notes} onChange={set('notes')} maxLength={500} placeholder="Ex.: é para presente 🎁" />
        </label>
      </section>

      <section className="card summary">
        <h2>Resumo</h2>
        <ul className="mini-items">
          {cart.items.map((i) => (
            <li key={cart.key(i)}>
              <span>{i.qty}× {i.name} <small className="muted">· {i.size === 'U' ? 'Único' : `Tam. ${i.size}`} · {i.color}</small></span>
              <b>{brl(i.priceCents * i.qty)}</b>
            </li>
          ))}
        </ul>
        <div className="sum-row"><span>Subtotal</span><span>{brl(cart.subtotal)}</span></div>
        <div className="sum-row">
          <span>Frete</span>
          <span>{method === 'retirada' ? 'Retirada grátis' : ship && !ship.error ? (ship.cents == null ? 'A combinar' : brl(ship.cents)) : 'Informe o CEP'}</span>
        </div>
        <div className="sum-row total"><span>Total</span><strong>{brl(total)}</strong></div>

        <label className={`consent ${errors.consent ? 'has-err' : ''}`}>
          <input type="checkbox" checked={consent} onChange={(e) => { setConsent(e.target.checked); setErrors((er) => ({ ...er, consent: undefined })); }} />
          <span>Concordo com o uso dos meus dados para processar e entregar este pedido, conforme a <Link to="/privacidade" target="_blank">política de privacidade</Link>.</span>
        </label>

        {msg && <p className="alert" role="alert">{msg}</p>}
        <button className="btn btn-block btn-wa" disabled={sending}>
          {sending ? 'Enviando…' : 'Finalizar e enviar pelo WhatsApp'}
        </button>
        <p className="muted small center">Seu pedido é registrado e abrimos o WhatsApp da loja com tudo preenchido.</p>
      </section>
    </form>
  );
}
