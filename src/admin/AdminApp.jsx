import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard, ClipboardList, Shirt, Boxes, Users, Settings as SettingsIcon, ScrollText, LogOut, Menu, X, ExternalLink,
  Bell, LogIn, KeyRound, Mail,
} from 'lucide-react';
import { authApi, adminApi } from '../services/api.js';
import { useStore } from '../hooks/useStore.jsx';
import { Alert, Field, Spinner, Toasts, cx } from '../components/ui.jsx';
import { Logo } from '../components/store/StoreLayout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Products from './pages/Products.jsx';
import ProductForm from './pages/ProductForm.jsx';
import Orders from './pages/Orders.jsx';
import OrderDetail from './pages/OrderDetail.jsx';
import Inventory from './pages/Inventory.jsx';
import Customers, { CustomerDetail } from './pages/Customers.jsx';
import Settings from './pages/Settings.jsx';
import AuditLog from './pages/AuditLog.jsx';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

/** Carrega dados do painel; se a sessão expirar, volta para o login */
export function useAdminData(fn, deps = []) {
  const { expire } = useAuth();
  const [st, set] = useState({ data: null, error: null, loading: true });
  const load = useCallback(() => {
    set((s) => ({ ...s, loading: true }));
    return fn().then((data) => set({ data, error: null, loading: false })).catch((error) => {
      if (error.status === 401) expire();
      set({ data: null, error, loading: false });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { load(); }, [load]);
  return { ...st, reload: load, setData: (d) => set((s) => ({ ...s, data: d })) };
}

function AuthShell({ title, children }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-[radial-gradient(circle_at_20%_10%,var(--c-blush),transparent_45%),radial-gradient(circle_at_90%_90%,var(--c-mint),transparent_40%)] p-4">
      <div className="card w-full max-w-sm p-7">
        <div className="flex justify-center"><Logo className="h-16" /></div>
        <h1 className="mt-4 text-center text-2xl">{title}</h1>
        {children}
      </div>
    </div>
  );
}

function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { onLogin(await authApi.login(email, password)); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <AuthShell title="Painel da loja">
      <p className="text-center text-sm text-muted">Acesso restrito à equipe da Diva Baby</p>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <Field label="E-mail"><input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
        <Field label="Senha"><input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
        {err && <Alert type="error">{err}</Alert>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? <Spinner /> : <LogIn className="size-5" />}Entrar</button>
      </form>
      <div className="mt-4 flex justify-between text-sm">
        <Link to="/admin/esqueci-senha" className="font-bold text-brand">Esqueci a senha</Link>
        <Link to="/" className="text-muted">Ver a loja</Link>
      </div>
      <div className="mt-5 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900">
        <b>Demonstração</b> (login simulado no navegador): demo@divababy.local · Demo@2026
        <button type="button" className="ml-2 font-bold underline" onClick={() => { setEmail('demo@divababy.local'); setPassword('Demo@2026'); }}>preencher</button>
      </div>
    </AuthShell>
  );
}

function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { setDone((await authApi.forgot(email)).message); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <AuthShell title="Recuperar senha">
      {done ? <Alert type="success" className="mt-4">{done}</Alert> : (
        <form onSubmit={submit} className="mt-5 space-y-4">
          <p className="text-sm text-muted">Informe o e-mail de acesso. Você receberá um link para criar uma nova senha.</p>
          <Field label="E-mail"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
          {err && <Alert type="error">{err}</Alert>}
          <button className="btn-primary w-full" disabled={busy}>{busy ? <Spinner /> : <Mail className="size-5" />}Enviar link</button>
        </form>
      )}
      <p className="mt-3 text-xs text-muted">Na demonstração não há envio de e-mail.</p>
      <Link to="/admin" className="mt-4 block text-center text-sm font-bold text-brand">Voltar ao login</Link>
    </AuthShell>
  );
}

function ResetPassword() {
  const [sp] = useSearchParams();
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { setMsg({ ok: true, text: (await authApi.reset(sp.get('token') || '', pw)).message }); } catch (x) { setMsg({ ok: false, text: x.message }); } finally { setBusy(false); }
  };
  return (
    <AuthShell title="Nova senha">
      {msg?.ok ? <Alert type="success" className="mt-4">{msg.text}</Alert> : (
        <form onSubmit={submit} className="mt-5 space-y-4">
          <Field label="Nova senha" hint="Mínimo de 8 caracteres, com letras e números"><input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required /></Field>
          {msg && <Alert type="error">{msg.text}</Alert>}
          <button className="btn-primary w-full" disabled={busy}>{busy ? <Spinner /> : <KeyRound className="size-5" />}Salvar senha</button>
        </form>
      )}
      <Link to="/admin" className="mt-4 block text-center text-sm font-bold text-brand">Ir para o login</Link>
    </AuthShell>
  );
}

const MENU = [
  ['', 'Dashboard', LayoutDashboard], ['pedidos', 'Pedidos', ClipboardList], ['produtos', 'Produtos', Shirt],
  ['estoque', 'Estoque', Boxes], ['clientes', 'Clientes', Users], ['configuracoes', 'Configurações', SettingsIcon],
  ['auditoria', 'Registro de atividades', ScrollText],
];

function Layout({ user, onLogout, children }) {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const [pending, setPending] = useState(0);
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => {
    adminApi.orders({ status: 'novo' }).then((r) => setPending(r.counts.novo || 0)).catch(() => {});
  }, [loc.pathname]);

  const Nav = (
    <nav className="flex flex-col gap-1" aria-label="Painel">
      {MENU.map(([to, label, Icon]) => (
        <NavLink key={to} to={`/admin${to ? `/${to}` : ''}`} end={!to}
          className={({ isActive }) => cx('flex min-h-11 items-center gap-3 rounded-2xl px-3 font-bold transition', isActive ? 'bg-petal text-brand' : 'text-ink/80 hover:bg-petal/60')}>
          <Icon className="size-5" />{label}
          {to === 'pedidos' && pending > 0 && <span className="ml-auto rounded-full bg-brand px-2 text-xs text-white">{pending}</span>}
        </NavLink>
      ))}
    </nav>
  );
  return (
    <div className="min-h-dvh bg-[#FBF7F6] lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="no-print hidden h-dvh flex-col border-r border-line bg-white p-4 lg:sticky lg:top-0 lg:flex">
        <Link to="/admin" className="mb-6 px-2"><Logo className="h-12" /><span className="mt-1 block text-xs font-extrabold uppercase tracking-wider text-muted">Painel da loja</span></Link>
        {Nav}
        <div className="mt-auto space-y-1 border-t border-line pt-4 text-sm">
          <p className="px-3 font-bold">{user.name}</p>
          <p className="px-3 text-xs text-muted">{user.email}</p>
          <a href="/" target="_blank" rel="noreferrer" className="flex min-h-10 items-center gap-2 rounded-xl px-3 hover:bg-petal"><ExternalLink className="size-4" />Ver a loja</a>
          <button onClick={onLogout} className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-left hover:bg-petal"><LogOut className="size-4" />Sair</button>
        </div>
      </aside>

      <div className="min-w-0">
        <div className="no-print flex items-center gap-2 bg-amber-100 px-4 py-2 text-center text-sm font-bold text-amber-900" role="note">
          <span className="mx-auto">⚠️ AMBIENTE DE DEMONSTRAÇÃO — Produtos, preços, clientes e pedidos são fictícios.</span>
        </div>
        <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-white/95 px-3 backdrop-blur lg:hidden">
          <button className="grid size-11 place-items-center rounded-full hover:bg-petal" onClick={() => setOpen(true)} aria-label="Abrir menu"><Menu /></button>
          <Logo className="h-9" />
          <Link to="/admin/pedidos?status=novo" className="relative ml-auto grid size-11 place-items-center rounded-full hover:bg-petal" aria-label={`Notificações: ${pending} pedidos novos`}>
            <Bell className="size-5" />{pending > 0 && <span className="absolute right-1 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] font-bold text-white">{pending}</span>}
          </Link>
        </header>
        <main className="mx-auto max-w-6xl p-4 sm:p-6">{children}</main>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-ink/40 lg:hidden" onClick={() => setOpen(false)}>
          <aside className="animate-fade-up flex h-full w-[min(300px,86vw)] flex-col bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between"><Logo className="h-10" /><button className="grid size-11 place-items-center rounded-full hover:bg-petal" onClick={() => setOpen(false)} aria-label="Fechar menu"><X /></button></div>
            {Nav}
            <div className="mt-auto border-t border-line pt-3 text-sm">
              <p className="px-3 font-bold">{user.name}</p>
              <a href="/" target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-2 px-3"><ExternalLink className="size-4" />Ver a loja</a>
              <button onClick={onLogout} className="flex min-h-11 items-center gap-2 px-3"><LogOut className="size-4" />Sair</button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

export default function AdminApp() {
  const [user, setUser] = useState(undefined);
  const nav = useNavigate();
  const { toasts } = useStore();
  useEffect(() => {
    document.title = 'Painel · Diva Baby';
    authApi.session().then(setUser).catch(() => setUser(null));
  }, []);
  const expire = useCallback(() => setUser(null), []);
  const logout = async () => { await authApi.logout().catch(() => {}); setUser(null); nav('/admin'); };

  if (user === undefined) return <div className="grid min-h-dvh place-items-center"><Spinner className="size-8 text-rose" /></div>;
  return (
    <AuthCtx.Provider value={{ user, expire }}>
      <Routes>
        <Route path="esqueci-senha" element={<ForgotPassword />} />
        <Route path="redefinir-senha" element={<ResetPassword />} />
        <Route path="*" element={!user ? <Login onLogin={setUser} /> : (
          <Layout user={user} onLogout={logout}>
            <Routes>
              <Route index element={<Dashboard />} />
              <Route path="pedidos" element={<Orders />} />
              <Route path="pedidos/:id" element={<OrderDetail />} />
              <Route path="produtos" element={<Products />} />
              <Route path="produtos/novo" element={<ProductForm />} />
              <Route path="produtos/:id" element={<ProductForm />} />
              <Route path="estoque" element={<Inventory />} />
              <Route path="clientes" element={<Customers />} />
              <Route path="clientes/:id" element={<CustomerDetail />} />
              <Route path="configuracoes" element={<Settings />} />
              <Route path="auditoria" element={<AuditLog />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </Layout>
        )} />
      </Routes>
      <Toasts toasts={toasts} />
    </AuthCtx.Provider>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl sm:text-3xl">{title}</h1>{subtitle && <p className="text-sm text-muted">{subtitle}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
