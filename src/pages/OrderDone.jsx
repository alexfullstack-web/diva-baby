import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { brl } from '../lib/format.js';
import { IconWhats } from '../components/Icons.jsx';

export default function OrderDone() {
  const { code } = useParams();
  const loc = useLocation();
  const [order] = useState(() => {
    if (loc.state?.code) return loc.state;
    try { return JSON.parse(sessionStorage.getItem(`order_${code}`)); } catch { return null; }
  });
  const fresh = !!loc.state?.code;
  const [count, setCount] = useState(fresh ? 3 : null);
  const [copied, setCopied] = useState(false);

  // Abre o WhatsApp automaticamente logo após finalizar
  useEffect(() => {
    if (count == null || !order) return;
    if (count === 0) {
      window.history.replaceState({}, ''); // não reabrir se a cliente voltar
      window.location.assign(order.whatsappUrl);
      return;
    }
    const t = setTimeout(() => setCount((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [count, order]);

  if (!order) {
    return (
      <div className="container section empty">
        <h1>Pedido {code}</h1>
        <p>Seu pedido foi registrado. Se precisar, fale com a loja pelo WhatsApp informando o número do pedido.</p>
        <Link className="btn" to="/">Voltar para a loja</Link>
      </div>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(order.message);
      setCopied(true);
    } catch { /* navegador sem permissão */ }
  };

  return (
    <div className="container section done">
      <div className="done-icon">💗</div>
      <h1>Pedido {order.code} registrado!</h1>
      <p>Total: <b>{brl(order.totalCents)}</b></p>
      <p className="muted">
        Agora é só enviar a mensagem no WhatsApp da loja para confirmar.
        {count != null && count > 0 && <> Abrindo em {count}…</>}
      </p>
      <a href={order.whatsappUrl} className="btn btn-wa btn-block" onClick={() => setCount(null)}>
        <IconWhats width={22} height={22} /> Enviar pedido no WhatsApp
      </a>
      {count != null && count > 0 && (
        <button className="btn-link" onClick={() => setCount(null)}>Não abrir agora</button>
      )}

      <details className="card msg-preview">
        <summary>Ver a mensagem que será enviada</summary>
        <pre>{order.message}</pre>
        <button className="btn btn-outline btn-sm" onClick={copy}>{copied ? 'Copiada ✓' : 'Copiar mensagem'}</button>
      </details>

      <Link to="/" className="btn-link">Voltar para a loja</Link>
    </div>
  );
}
