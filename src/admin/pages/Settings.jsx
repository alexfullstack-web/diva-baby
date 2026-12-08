import { useEffect, useState } from 'react';
import { Store, Palette, Image as ImageIcon, FileText, Truck, Boxes, Save, Plus, Trash2, Upload, AlertTriangle, RotateCcw } from 'lucide-react';
import { adminApi, clearCache } from '../../services/api.js';
import { useAdminData, useAuth, PageHeader } from '../AdminApp.jsx';
import { useStore, applyTheme } from '../../hooks/useStore.jsx';
import { Switch } from './Products.jsx';
import { Field, Alert, Spinner, Skeleton, ConfirmModal, cx } from '../../components/ui.jsx';
import { fmtPhone, moneyInput, parseMoney } from '../../lib/format.js';

const TABS = [['loja', 'Loja', Store], ['aparencia', 'Aparência', Palette], ['banners', 'Banners', ImageIcon], ['textos', 'Textos', FileText], ['entrega', 'Entrega e pagamento', Truck], ['estoque', 'Estoque e LGPD', Boxes]];
// Reduz a imagem antes de guardar (na demonstração ela fica no navegador)
const toDataUrl = (file, max = 900) => new Promise((res, rej) => {
  const img = new Image();
  img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    res(c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/webp', 0.8)); URL.revokeObjectURL(img.src); };
  img.onerror = () => rej(new Error('Não foi possível ler esta imagem.'));
  img.src = URL.createObjectURL(file);
});

function Banners() {
  const { toast } = useStore();
  const { data, reload } = useAdminData(() => adminApi.banners(), []);
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [err, setErr] = useState('');
  const save = async () => {
    setErr('');
    try {
      const b = { ...edit, sort: Number(edit.sort) || 0, imageUrl: edit.imageUrl || null };
      if (edit.id) await adminApi.updateBanner(edit.id, b); else await adminApi.createBanner(b);
      clearCache(); toast('Banner salvo'); setEdit(null); reload();
    } catch (e) { setErr(e.message); }
  };
  const upload = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try { const { url } = await adminApi.upload(await toDataUrl(f)); setEdit((x) => ({ ...x, imageUrl: url })); } catch (x) { setErr(x.message); }
  };
  if (!data) return <Skeleton className="h-40" />;
  return (
    <div className="space-y-3">
      {data.map((b) => (
        <div key={b.id} className="flex items-center gap-3 rounded-2xl p-3" style={{ background: b.background }}>
          {b.imageUrl ? <img src={b.imageUrl} alt="" className="h-16 w-12 rounded-xl object-cover" /> : <div className="grid h-16 w-12 place-items-center rounded-xl bg-white/60"><ImageIcon className="size-5 text-muted" /></div>}
          <div className="min-w-0 flex-1"><b className="block truncate">{b.title}</b><span className="text-xs text-ink/60">{b.active ? 'Ativo' : 'Inativo'} · ordem {b.sort} · {b.ctaLink}</span></div>
          <button className="btn-ghost btn-sm bg-white/70" onClick={() => { setErr(''); setEdit(b); }}>Editar</button>
          <button className="grid size-10 place-items-center rounded-full bg-white/70 text-rose-600" onClick={() => setDel(b)} aria-label={`Excluir banner ${b.title}`}><Trash2 className="size-4" /></button>
        </div>
      ))}
      <button className="btn-outline btn-sm" onClick={() => { setErr(''); setEdit({ title: '', subtitle: '', ctaLabel: 'Ver mais', ctaLink: '/loja', imageUrl: '', background: '#FBE3E4', active: true, sort: data.length }); }}><Plus className="size-4" />Novo banner</button>
      {edit && (
        <div className="card mt-2 space-y-3 p-4 ring-2 ring-rose/40">
          <h3 className="text-lg">{edit.id ? 'Editar banner' : 'Novo banner'}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Título"><input className="input" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} maxLength={80} /></Field>
            <Field label="Subtítulo"><input className="input" value={edit.subtitle} onChange={(e) => setEdit({ ...edit, subtitle: e.target.value })} maxLength={160} /></Field>
            <Field label="Texto do botão"><input className="input" value={edit.ctaLabel} onChange={(e) => setEdit({ ...edit, ctaLabel: e.target.value })} maxLength={30} /></Field>
            <Field label="Link do botão" hint="Ex.: /categoria/vestidos"><input className="input" value={edit.ctaLink} onChange={(e) => setEdit({ ...edit, ctaLink: e.target.value })} /></Field>
            <Field label="Cor de fundo"><input type="color" className="h-12 w-full cursor-pointer rounded-2xl" value={edit.background} onChange={(e) => setEdit({ ...edit, background: e.target.value.toUpperCase() })} /></Field>
            <Field label="Ordem"><input className="input" type="number" min="0" value={edit.sort} onChange={(e) => setEdit({ ...edit, sort: e.target.value })} /></Field>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {edit.imageUrl && <img src={edit.imageUrl} alt="" className="h-20 w-16 rounded-xl object-cover" />}
            <label className="btn-ghost btn-sm cursor-pointer"><Upload className="size-4" />{edit.imageUrl ? 'Trocar imagem' : 'Enviar imagem'}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={upload} /></label>
            {edit.imageUrl && <button className="text-sm font-bold text-rose-600" onClick={() => setEdit({ ...edit, imageUrl: '' })}>Remover imagem</button>}
            <span className="ml-auto flex items-center gap-2 font-semibold">Ativo <Switch checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} label="Banner ativo" /></span>
          </div>
          {err && <Alert type="error">{err}</Alert>}
          <div className="flex justify-end gap-2"><button className="btn-ghost btn-sm" onClick={() => setEdit(null)}>Cancelar</button><button className="btn-primary btn-sm" onClick={save}><Save className="size-4" />Salvar banner</button></div>
        </div>
      )}
      <ConfirmModal open={!!del} onClose={() => setDel(null)} danger confirmLabel="Excluir" title="Excluir banner?" message={del?.title}
        onConfirm={async () => { await adminApi.deleteBanner(del.id); clearCache(); setDel(null); toast('Banner excluído'); reload(); }} />
    </div>
  );
}

export default function Settings() {
  const { toast } = useStore();
  const { user } = useAuth();
  const [tab, setTab] = useState('loja');
  const [s, setS] = useState(null);
  const [money, setMoney] = useState({});
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const resetDemo = async () => {
    try { await adminApi.resetDemo(); clearCache(); window.location.assign('/admin'); } catch (e) { setErr(e.message); setResetOpen(false); }
  };
  const load = () => adminApi.settings().then((d) => {
    setS(d);
    setMoney({ ...Object.fromEntries(Object.entries(d.shipping.table).map(([k, v]) => [k, moneyInput(v)])), freeAbove: d.shipping.freeAbove ? moneyInput(d.shipping.freeAbove) : '' });
  }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  if (!s) return err ? <Alert type="error">{err}</Alert> : <Skeleton className="h-96" />;

  const readOnly = user.role !== 'admin';
  const up = (sec, k, v) => setS((x) => ({ ...x, [sec]: { ...x[sec], [k]: v } }));
  const upAddr = (k, v) => setS((x) => ({ ...x, store: { ...x.store, address: { ...x.store.address, [k]: v } } }));
  const upTheme = (k, v) => { up('theme', k, v); applyTheme({ ...s.theme, [k]: v }); };
  const save = async (sections) => {
    setErr(''); setSaving(true);
    try {
      const body = Object.fromEntries(sections.map((k) => [k, s[k]]));
      if (body.shipping) {
        body.shipping = { ...body.shipping, table: Object.fromEntries(['local', 'estado', 'nordeste', 'outras'].map((k) => [k, parseMoney(money[k])])), freeAbove: parseMoney(money.freeAbove) || 0 };
      }
      setS(await adminApi.saveSettings(body)); clearCache(); toast('Configurações salvas');
    } catch (e) { setErr(e.message); } finally { setSaving(false); }
  };
  const SaveBtn = ({ sections }) => (
    <div className="mt-5 flex justify-end"><button className="btn-primary btn-sm" disabled={saving || readOnly} onClick={() => save(sections)}>{saving ? <Spinner className="size-4" /> : <Save className="size-4" />}Salvar</button></div>
  );
  const logoUpload = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try { const { url } = await adminApi.upload(await toDataUrl(f)); up('store', 'logoUrl', url); } catch (x) { setErr(x.message); }
  };
  const fakeWhats = s.store.whatsapp.startsWith('5500');

  return (
    <>
      <PageHeader title="Configurações" subtitle={readOnly ? 'Somente leitura para o seu usuário' : 'Mudanças aparecem na loja em até 1 minuto'} />
      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
        {TABS.map(([k, l, I]) => <button key={k} onClick={() => setTab(k)} className={cx('chip shrink-0', tab === k && 'chip-on')}><I className="size-4" />{l}</button>)}
      </div>
      {err && <Alert type="error" className="mb-4">{err}</Alert>}

      <section className="card p-5">
        {tab === 'loja' && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nome da loja"><input className="input" value={s.store.name} onChange={(e) => up('store', 'name', e.target.value)} /></Field>
              <Field label="Frase de apresentação"><input className="input" value={s.store.tagline} onChange={(e) => up('store', 'tagline', e.target.value)} /></Field>
              <Field label="WhatsApp da loja (recebe os pedidos)" hint={fakeWhats ? undefined : `Aparece como ${fmtPhone(s.store.whatsapp)}`}
                error={fakeWhats ? 'Número fictício de demonstração — troque pelo número real antes de divulgar.' : undefined}>
                <input className="input" inputMode="numeric" value={s.store.whatsapp} onChange={(e) => up('store', 'whatsapp', e.target.value.replace(/\D/g, ''))} placeholder="55 + DDD + número" />
              </Field>
              <Field label="Instagram"><input className="input" value={s.store.instagram} onChange={(e) => up('store', 'instagram', e.target.value)} /></Field>
              <Field label="E-mail (opcional)"><input className="input" type="email" value={s.store.email} onChange={(e) => up('store', 'email', e.target.value)} /></Field>
              <Field label="Horário de funcionamento"><input className="input" value={s.store.hours} onChange={(e) => up('store', 'hours', e.target.value)} /></Field>
              <Field label="Endereço"><input className="input" value={s.store.address.street} onChange={(e) => upAddr('street', e.target.value)} /></Field>
              <Field label="Bairro"><input className="input" value={s.store.address.district} onChange={(e) => upAddr('district', e.target.value)} /></Field>
              <div className="grid grid-cols-[1fr_80px_130px] gap-3 sm:col-span-2">
                <Field label="Cidade"><input className="input" value={s.store.address.city} onChange={(e) => upAddr('city', e.target.value)} /></Field>
                <Field label="UF"><input className="input" maxLength={2} value={s.store.address.state} onChange={(e) => upAddr('state', e.target.value.toUpperCase())} /></Field>
                <Field label="CEP"><input className="input" maxLength={9} value={s.store.address.cep} onChange={(e) => upAddr('cep', e.target.value)} /></Field>
              </div>
            </div>
            <div className="mt-4"><span className="label">Logotipo</span>
              <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-petal/50 p-3">
                {s.store.logoUrl && <img src={s.store.logoUrl} alt="Logo" className="h-14 w-auto" />}
                <label className="btn-ghost btn-sm cursor-pointer bg-white"><Upload className="size-4" />Enviar logo<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={logoUpload} /></label>
              </div>
            </div>
            <SaveBtn sections={['store']} />
          </>
        )}
        {tab === 'aparencia' && (
          <>
            <p className="mb-4 text-sm text-muted">Cores tiradas do logotipo. A mudança aparece na hora (prévia) e vale para todos depois de salvar.</p>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[['primary', 'Botões e preços'], ['rose', 'Rosa do logo'], ['blush', 'Rosa claro'], ['mint', 'Menta'], ['mintDark', 'Menta escuro'], ['lilac', 'Lilás'], ['gold', 'Dourado'], ['background', 'Fundo']].map(([k, l]) => (
                <label key={k} className="flex flex-col items-center gap-2 rounded-2xl bg-petal/40 p-3 text-center text-sm font-bold">
                  <input type="color" className="size-14 cursor-pointer rounded-xl border-0 bg-transparent" value={s.theme[k]} onChange={(e) => upTheme(k, e.target.value.toUpperCase())} />{l}
                  <span className="text-xs font-normal text-muted">{s.theme[k]}</span>
                </label>
              ))}
            </div>
            <SaveBtn sections={['theme']} />
          </>
        )}
        {tab === 'banners' && <Banners />}
        {tab === 'textos' && (
          <>
            <p className="mb-4 text-sm text-muted">Linhas começando com “•” viram lista. Deixe uma linha em branco entre os parágrafos.</p>
            <div className="space-y-4">
              {[['about', 'Sobre a loja'], ['exchanges', 'Política de trocas e devoluções'], ['shipping', 'Informações de entrega'], ['privacy', 'Política de privacidade'], ['contact', 'Texto da página de contato']].map(([k, l]) => (
                <Field key={k} label={l}><textarea className="input min-h-32 py-3" value={s.pages[k]} onChange={(e) => up('pages', k, e.target.value)} /></Field>
              ))}
            </div>
            <SaveBtn sections={['pages']} />
          </>
        )}
        {tab === 'entrega' && (
          <>
            <h3 className="text-lg">Frete</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              <button className={cx('chip', s.shipping.mode === 'combinar' && 'chip-on')} onClick={() => up('shipping', 'mode', 'combinar')}>Frete a combinar</button>
              <button className={cx('chip', s.shipping.mode === 'tabela' && 'chip-on')} onClick={() => up('shipping', 'mode', 'tabela')}>Tabela por região</button>
            </div>
            {s.shipping.mode === 'tabela' && (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[['local', 'Floriano e região'], ['estado', 'Piauí'], ['nordeste', 'Nordeste'], ['outras', 'Outras regiões']].map(([k, l]) => (
                  <Field key={k} label={`${l} (R$)`} hint="Vazio = a combinar"><input className="input" inputMode="decimal" value={money[k] ?? ''} onChange={(e) => setMoney({ ...money, [k]: e.target.value })} /></Field>
                ))}
              </div>
            )}
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Frete grátis acima de (R$)" hint="Vazio desliga"><input className="input" inputMode="decimal" value={money.freeAbove ?? ''} onChange={(e) => setMoney({ ...money, freeAbove: e.target.value })} /></Field>
              <Field label="Integração de frete" hint="Correios e Melhor Envio estão preparados no código, mas desativados nesta demonstração">
                <select className="input" value={s.shipping.provider} onChange={(e) => up('shipping', 'provider', e.target.value)}>
                  <option value="manual">Manual (tabela ou a combinar)</option><option value="melhorenvio" disabled>Melhor Envio (em breve)</option><option value="correios" disabled>Correios (em breve)</option>
                </select>
              </Field>
            </div>
            <h3 className="mt-6 text-lg">Pagamento</h3>
            <div className="mt-2 space-y-2">
              {[['pix', 'Pix'], ['cartao', 'Cartão'], ['combinar', 'Combinar pagamento']].map(([k, l]) => (
                <div key={k} className="flex min-h-11 items-center justify-between rounded-2xl bg-petal/40 px-4"><span className="font-semibold">{l}</span><Switch checked={s.payments[k]} onChange={(v) => up('payments', k, v)} label={l} /></div>
              ))}
            </div>
            <Field className="mt-4" label="Aviso de pagamento no checkout"><input className="input" value={s.payments.note} onChange={(e) => up('payments', 'note', e.target.value)} /></Field>
            <Alert type="info" className="mt-4">Pagamento online (Mercado Pago, Pix automático e cartão) está preparado no código, mas nenhuma cobrança é feita nesta demonstração.</Alert>
            <SaveBtn sections={['shipping', 'payments']} />
          </>
        )}
        {tab === 'estoque' && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Avisar estoque baixo a partir de (unidades)"><input className="input" type="number" min="0" max="100" value={s.inventory.lowStockThreshold} onChange={(e) => up('inventory', 'lowStockThreshold', Number(e.target.value) || 0)} /></Field>
              <Field label="Anonimizar clientes sem compras há (meses)" hint="Regra de retenção de dados (LGPD)"><input className="input" type="number" min="6" max="120" value={s.privacy.retentionMonths} onChange={(e) => up('privacy', 'retentionMonths', Number(e.target.value) || 24)} /></Field>
            </div>
            <div className="mt-4 flex min-h-11 items-center justify-between rounded-2xl bg-petal/40 px-4">
              <span><b className="block">Consulta automática de CEP</b><span className="text-xs text-muted">Preenche o endereço pelo ViaCEP. Desligada na demonstração.</span></span>
              <Switch checked={s.integrations.cepLookup} onChange={(v) => up('integrations', 'cepLookup', v)} label="Consulta automática de CEP" />
            </div>
            <SaveBtn sections={['inventory', 'privacy', 'integrations']} />
            <div className="mt-6 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-4">
              <b className="block">Restaurar dados de demonstração</b>
              <p className="text-sm text-amber-900">Apaga pedidos, produtos e alterações feitas neste navegador e volta tudo ao estado inicial. Útil antes de cada apresentação.</p>
              <button className="btn-sm btn mt-3 bg-amber-500 text-white" disabled={readOnly} onClick={() => setResetOpen(true)}><RotateCcw className="size-4" />Restaurar demonstração</button>
            </div>
          </>
        )}
      </section>
      <ConfirmModal open={resetOpen} onClose={() => setResetOpen(false)} onConfirm={resetDemo} danger confirmLabel="Restaurar"
        title="Restaurar a demonstração?" message="Todos os dados deste navegador voltam ao estado inicial (produtos, pedidos, clientes e configurações)." />
      {fakeWhats && tab !== 'loja' && <p className="mt-4 flex items-center gap-2 text-sm font-bold text-amber-800"><AlertTriangle className="size-4" />O WhatsApp da loja ainda é o número fictício.</p>}
    </>
  );
}
