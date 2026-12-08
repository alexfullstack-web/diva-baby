import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CheckCircle2, MessageCircle, Copy, Heart, PackageSearch, MapPin, Clock, Mail, Compass, Info, Truck, RefreshCcw, Shield } from 'lucide-react';
import { Instagram } from '../../components/icons.jsx';
import { storeApi } from '../../services/api.js';
import { useStore, useAsync } from '../../hooks/useStore.jsx';
import { ProductGrid } from '../../components/store/ProductCard.jsx';
import { EmptyState, Field, Alert, StatusBadge, Spinner, Skeleton } from '../../components/ui.jsx';
import { brl, fmtDateTime, fmtPhone, maskPhone, sizeLabel, whatsappLink } from '../../lib/format.js';

/* ---------- Pedido enviado (abre o WhatsApp da loja) ---------- */
export function OrderSuccess() {
  const { number } = useParams();
  const loc = useLocation();
  const [order] = useState(() => {
    if (loc.state?.number) return loc.state;
    try { return JSON.parse(sessionStorage.getItem(`pedido_${number}`)); } catch { return null; }
  });
  const [count, setCount] = useState(loc.state?.fresh ? 4 : null);
  const [copied, setCopied] = useState(false);

  useEffect(() => { document.title = 'Pedido enviado · Diva Baby'; }, []);
  useEffect(() => {
    if (count == null || !order) return;
    if (count === 0) {
      window.history.replaceState({}, ''); // não reabre ao voltar
      window.location.assign(order.whatsappUrl);
      setCount(null);
      return;
    }
    const t = setTimeout(() => setCount((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [count, order]);

  if (!order) {
    return <EmptyState icon={CheckCircle2} title={`Pedido #${String(number).padStart(6, '0')}`} text="Seu pedido foi registrado. Para acompanhar, use “Meus pedidos”."
      action={<Link className="btn-primary" to="/meus-pedidos">Acompanhar pedido</Link>} />;
  }
  const copy = async () => { try { await navigator.clipboard.writeText(order.message); setCopied(true); } catch { /* sem permissão */ } };

  return (
    <div className="mx-auto max-w-xl px-4 pt-10 text-center">
      <div className="mx-auto grid size-20 place-items-center rounded-full bg-mint/40"><CheckCircle2 className="size-11 text-mint-dark" /></div>
      <h1 className="mt-4 text-3xl">Pedido {order.code} registrado!</h1>
      <p className="mt-2 text-muted">Total: <b className="text-ink">{brl(order.totalCents)}</b>{order.shippingPending ? ' + frete a combinar' : ''}</p>
      <p className="mt-1 text-muted">Agora envie a mensagem no WhatsApp para a loja confirmar.{count > 0 && <> Abrindo em <b>{count}</b>…</>}</p>
      <a href={order.whatsappUrl} onClick={() => setCount(null)} className="btn mt-6 w-full bg-[#25D366] text-white shadow-lg shadow-emerald-600/20">
        <MessageCircle className="size-5" />Enviar pedido no WhatsApp
      </a>
      {count > 0 && <button className="mt-2 min-h-11 text-sm font-bold text-muted underline" onClick={() => setCount(null)}>Não abrir agora</button>}
      <details className="mt-6 rounded-3xl bg-white p-4 text-left shadow-soft">
        <summary className="cursor-pointer font-bold">Ver a mensagem do pedido</summary>
        <pre className="mt-3 whitespace-pre-wrap rounded-2xl bg-emerald-50 p-4 font-sans text-sm">{order.message}</pre>
        <button className="btn-ghost btn-sm mt-3" onClick={copy}><Copy className="size-4" />{copied ? 'Copiada!' : 'Copiar mensagem'}</button>
      </details>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link to="/meus-pedidos" className="btn-outline btn-sm">Acompanhar pedido</Link>
        <Link to="/" className="btn-ghost btn-sm">Voltar para a loja</Link>
      </div>
    </div>
  );
}

/* ---------- Favoritos ---------- */
export function Favorites() {
  const { favorites } = useStore();
  const ids = favorites.join(',');
  const list = useAsync(() => (ids ? storeApi.products({ ids, limit: 100 }) : Promise.resolve([])), [ids]);
  useEffect(() => { document.title = 'Favoritos · Diva Baby'; }, []);
  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-5">
      <h1 className="text-3xl">Favoritos</h1>
      <p className="mb-5 text-sm text-muted">Ficam salvos neste aparelho.</p>
      {!favorites.length || (list.data && !list.data.length)
        ? <EmptyState icon={Heart} title="Nenhum favorito ainda" text="Toque no coração dos produtos para guardar aqui." action={<Link className="btn-primary" to="/loja">Explorar a loja</Link>} />
        : <ProductGrid products={list.data || []} loading={list.loading} count={Math.min(favorites.length, 8)} />}
    </div>
  );
}

/* ---------- Meus pedidos (consulta por número + telefone) ---------- */
export function MyOrders() {
  const [number, setNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { document.title = 'Meus pedidos · Diva Baby'; }, []);
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setRes(null); setBusy(true);
    try { setRes(await storeApi.lookupOrder(number, phone)); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="mx-auto max-w-xl px-4 pt-6">
      <h1 className="text-3xl">Meus pedidos</h1>
      <p className="mt-1 text-muted">Acompanhe o status com o número do pedido e o telefone usado na compra.</p>
      <form onSubmit={submit} className="card mt-5 grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Número do pedido"><input className="input" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="#000015" required /></Field>
        <Field label="Telefone"><input className="input" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} inputMode="tel" placeholder="(89) 9____-____" required /></Field>
        <button className="btn-primary sm:col-span-2" disabled={busy}>{busy ? <Spinner /> : <PackageSearch className="size-5" />}Consultar</button>
      </form>
      {err && <Alert type="error" className="mt-4">{err}</Alert>}
      {res && (
        <div className="card mt-5 p-5">
          <div className="flex items-center justify-between gap-3"><h2 className="text-xl">Pedido {res.code}</h2><StatusBadge status={res.status} /></div>
          <p className="text-sm text-muted">Feito em {fmtDateTime(res.createdAt)} · atualizado em {fmtDateTime(res.updatedAt)}</p>
          <ul className="mt-3 space-y-1 text-sm">{res.items.map((i, k) => <li key={k}>{i.quantity}× {i.name} — tam. {sizeLabel(i.size)}, {i.color}</li>)}</ul>
          <p className="mt-3 font-bold">Total: {brl(res.totalCents)}</p>
        </div>
      )}
    </div>
  );
}

/* ---------- Páginas de texto ---------- */
function RichText({ text = '' }) {
  return text.split(/\n{2,}/).map((block, i) => {
    const lines = block.split('\n');
    if (lines.every((l) => /^\s*[•-]/.test(l))) {
      return <ul key={i} className="my-3 list-disc space-y-1 pl-6">{lines.map((l, j) => <li key={j}>{l.replace(/^\s*[•-]\s*/, '')}</li>)}</ul>;
    }
    return <p key={i} className="my-3">{lines.map((l, j) => <span key={j}>{l}{j < lines.length - 1 && <br />}</span>)}</p>;
  });
}
const PAGES = {
  about: ['Sobre a loja', Info], exchanges: ['Trocas e devoluções', RefreshCcw], shipping: ['Entregas e envios', Truck], privacy: ['Política de privacidade', Shield],
};
export function InfoPage({ page }) {
  const { settings } = useStore();
  const [title, Icon] = PAGES[page];
  useEffect(() => { document.title = `${title} · Diva Baby`; }, [title]);
  return (
    <div className="mx-auto max-w-3xl px-4 pt-6">
      <nav className="text-sm text-muted"><Link to="/" className="hover:text-brand">Início</Link> / {title}</nav>
      <div className="mt-3 flex items-center gap-3"><span className="grid size-12 place-items-center rounded-2xl bg-petal text-brand"><Icon className="size-6" /></span><h1 className="text-3xl">{title}</h1></div>
      <article className="card mt-5 p-6 leading-relaxed">{settings ? <RichText text={settings.pages[page]} /> : <Skeleton className="h-40" />}</article>
    </div>
  );
}

export function Contact() {
  const { settings } = useStore();
  const s = settings?.store;
  useEffect(() => { document.title = 'Contato · Diva Baby'; }, []);
  if (!s) return <div className="mx-auto max-w-3xl px-4 pt-6"><Skeleton className="h-64" /></div>;
  const map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.address.street}, ${s.address.city} - ${s.address.state}`)}`;
  return (
    <div className="mx-auto max-w-3xl px-4 pt-6">
      <h1 className="text-3xl">Contato</h1>
      <p className="mt-1 text-muted">{settings.pages.contact}</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <a href={whatsappLink(s.whatsapp, 'Olá! Vim pelo site da Diva Baby.')} target="_blank" rel="noreferrer" className="card flex gap-4 p-5 transition hover:-translate-y-0.5">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-emerald-600"><MessageCircle className="size-6" /></span>
          <span><b className="block">WhatsApp</b>{fmtPhone(s.whatsapp)}</span>
        </a>
        {s.instagram && (
          <a href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noreferrer" className="card flex gap-4 p-5 transition hover:-translate-y-0.5">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-petal text-brand"><Instagram className="size-6" /></span>
            <span><b className="block">Instagram</b>@{s.instagram}</span>
          </a>
        )}
        <a href={map} target="_blank" rel="noreferrer" className="card flex gap-4 p-5 transition hover:-translate-y-0.5">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-mint/30 text-mint-dark"><MapPin className="size-6" /></span>
          <span><b className="block">Endereço</b>{s.address.street}<br />{s.address.city}-{s.address.state}<br /><span className="text-sm font-bold text-brand">Abrir no mapa</span></span>
        </a>
        <div className="card flex gap-4 p-5">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-lilac/40 text-violet-700"><Clock className="size-6" /></span>
          <span><b className="block">Horário</b>{s.hours}</span>
        </div>
        {s.email && (
          <a href={`mailto:${s.email}`} className="card flex gap-4 p-5"><span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-petal text-brand"><Mail className="size-6" /></span><span><b className="block">E-mail</b>{s.email}</span></a>
        )}
      </div>
    </div>
  );
}

export function NotFound() {
  return <EmptyState icon={Compass} title="Página não encontrada" text="O link pode estar errado ou a página saiu do ar." action={<Link className="btn-primary" to="/">Voltar para a loja</Link>} />;
}
