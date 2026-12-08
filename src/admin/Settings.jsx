import { useEffect, useState } from 'react';
import { api, clearCache } from '../lib/api.js';
import { applyTheme } from '../lib/store.jsx';
import { fmtPhone } from '../lib/format.js';

const reais = (c) => (c / 100).toFixed(2).replace('.', ',');
const cents = (s) => Math.max(0, Math.round(Number(String(s).replace(',', '.')) * 100) || 0);

export default function Settings() {
  const [s, setS] = useState(null);
  const [money, setMoney] = useState({});
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api('/admin/settings').then((d) => {
      setS(d);
      setMoney({
        local: reais(d.shipping.table.local), estado: reais(d.shipping.table.estado),
        nordeste: reais(d.shipping.table.nordeste), outras: reais(d.shipping.table.outras),
        freeAbove: reais(d.shipping.freeAbove),
      });
    }).catch((e) => setMsg({ ok: false, text: e.message }));
  }, []);

  if (!s) return msg ? <p className="alert">{msg.text}</p> : <div className="skeleton" style={{ height: 300 }} />;

  const up = (section, key, value) => setS((x) => ({ ...x, [section]: { ...x[section], [key]: value } }));
  const upAddr = (key, value) => setS((x) => ({ ...x, store: { ...x.store, address: { ...x.store.address, [key]: value } } }));
  const upBanner = (i, key, value) => setS((x) => ({ ...x, banners: x.banners.map((b, j) => (j === i ? { ...b, [key]: value } : b)) }));
  const upTheme = (key, value) => {
    setS((x) => ({ ...x, theme: { ...x.theme, [key]: value } }));
    applyTheme({ ...s.theme, [key]: value });
  };

  const uploadTo = async (e, onUrl) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(file); });
    try {
      const { url } = await api('/admin/upload', { method: 'POST', body: { dataUrl } });
      onUrl(url);
    } catch (er) {
      setMsg({ ok: false, text: er.message });
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const body = {
        store: s.store, theme: s.theme, banners: s.banners, pages: s.pages, inventory: s.inventory,
        payments: s.payments,
        shipping: {
          ...s.shipping,
          table: { local: cents(money.local), estado: cents(money.estado), nordeste: cents(money.nordeste), outras: cents(money.outras) },
          freeAbove: cents(money.freeAbove),
        },
      };
      const saved = await api('/admin/settings', { method: 'PUT', body });
      setS(saved);
      clearCache();
      setMsg({ ok: true, text: 'Configurações salvas ✓' });
    } catch (er) {
      setMsg({ ok: false, text: er.message });
    } finally {
      setSaving(false);
    }
  };

  const fakeNumber = s.store.whatsapp.startsWith('5500');

  return (
    <form className="adm-page" onSubmit={save}>
      <h1>Configurações</h1>

      <div className="adm-card">
        <h2>Loja</h2>
        <div className="row-3">
          <label className="field"><span>Nome da loja</span><input value={s.store.name} onChange={(e) => up('store', 'name', e.target.value)} /></label>
          <label className="field"><span>Instagram (sem @)</span><input value={s.store.instagram} onChange={(e) => up('store', 'instagram', e.target.value)} /></label>
        </div>
        <label className="field"><span>Frase de apresentação</span><input value={s.store.tagline} onChange={(e) => up('store', 'tagline', e.target.value)} /></label>
        <label className={`field ${fakeNumber ? 'has-warn' : ''}`}>
          <span>WhatsApp da loja (55 + DDD + número) — recebe os pedidos</span>
          <input inputMode="numeric" value={s.store.whatsapp} onChange={(e) => up('store', 'whatsapp', e.target.value.replace(/\D/g, ''))} placeholder="5589999999999" />
          {fakeNumber ? <em className="warn">⚠️ Número fictício de demonstração. Coloque o número real da loja antes de divulgar.</em>
            : <small className="muted">Mostrado como {fmtPhone(s.store.whatsapp)}</small>}
        </label>
        <label className="field"><span>Horário de funcionamento</span><input value={s.store.hours} onChange={(e) => up('store', 'hours', e.target.value)} /></label>
        <div className="row-3">
          <label className="field"><span>Endereço</span><input value={s.store.address.street} onChange={(e) => upAddr('street', e.target.value)} /></label>
          <label className="field"><span>Bairro</span><input value={s.store.address.district} onChange={(e) => upAddr('district', e.target.value)} /></label>
        </div>
        <div className="row-4">
          <label className="field"><span>Cidade</span><input value={s.store.address.city} onChange={(e) => upAddr('city', e.target.value)} /></label>
          <label className="field"><span>UF</span><input maxLength={2} value={s.store.address.state} onChange={(e) => upAddr('state', e.target.value.toUpperCase())} /></label>
          <label className="field"><span>CEP</span><input maxLength={9} value={s.store.address.cep} onChange={(e) => upAddr('cep', e.target.value)} /></label>
        </div>
        <div className="field">
          <span>Logo</span>
          <div className="logo-edit">
            {s.store.logoUrl ? <img src={s.store.logoUrl} alt="Logo" /> : <span className="logo-ph">♥ logo</span>}
            <label className="btn btn-sm btn-outline">Enviar logo<input type="file" accept="image/*" hidden onChange={(e) => uploadTo(e, (url) => up('store', 'logoUrl', url))} /></label>
            {s.store.logoUrl && <button type="button" className="btn-link" onClick={() => up('store', 'logoUrl', '')}>Remover</button>}
          </div>
        </div>
      </div>

      <div className="adm-card">
        <h2>Cores da loja</h2>
        <div className="theme-row">
          {[['primary', 'Principal'], ['secondary', 'Secundária'], ['accent', 'Destaque'], ['background', 'Fundo']].map(([k, label]) => (
            <label key={k} className="theme-pick"><input type="color" value={s.theme[k]} onChange={(e) => upTheme(k, e.target.value)} /><span>{label}</span></label>
          ))}
        </div>
      </div>

      <div className="adm-card">
        <h2>Banners da página inicial</h2>
        {s.banners.map((b, i) => (
          <div key={i} className="banner-edit" style={{ background: b.color }}>
            <div className="row-3">
              <label className="field"><span>Título</span><input value={b.title} onChange={(e) => upBanner(i, 'title', e.target.value)} /></label>
              <label className="field"><span>Texto do botão</span><input value={b.cta} onChange={(e) => upBanner(i, 'cta', e.target.value)} /></label>
            </div>
            <label className="field"><span>Subtítulo</span><input value={b.subtitle} onChange={(e) => upBanner(i, 'subtitle', e.target.value)} /></label>
            <div className="row-3">
              <label className="field"><span>Link do botão</span><input value={b.link} onChange={(e) => upBanner(i, 'link', e.target.value)} /></label>
              <label className="field"><span>Cor de fundo</span><input type="color" value={b.color} onChange={(e) => upBanner(i, 'color', e.target.value)} /></label>
            </div>
            <div className="logo-edit">
              {b.imageUrl && <img src={b.imageUrl} alt="" />}
              <label className="btn btn-sm btn-outline">{b.imageUrl ? 'Trocar imagem' : 'Enviar imagem'}<input type="file" accept="image/*" hidden onChange={(e) => uploadTo(e, (url) => upBanner(i, 'imageUrl', url))} /></label>
              {b.imageUrl && <button type="button" className="btn-link" onClick={() => upBanner(i, 'imageUrl', '')}>Remover imagem</button>}
              <button type="button" className="btn-link danger" onClick={() => setS((x) => ({ ...x, banners: x.banners.filter((_, j) => j !== i) }))}>Excluir banner</button>
            </div>
          </div>
        ))}
        {s.banners.length < 5 && (
          <button type="button" className="btn-link" onClick={() => setS((x) => ({ ...x, banners: [...x.banners, { title: 'Novo banner', subtitle: '', cta: 'Ver mais', link: '/produtos', imageUrl: '', color: '#fff1c9' }] }))}>+ Adicionar banner</button>
        )}
      </div>

      <div className="adm-card">
        <h2>Frete</h2>
        <div className="chips">
          <button type="button" className={`chip ${s.shipping.mode === 'regiao' ? 'on' : ''}`} onClick={() => up('shipping', 'mode', 'regiao')}>Tabela por região</button>
          <button type="button" className={`chip ${s.shipping.mode === 'combinar' ? 'on' : ''}`} onClick={() => up('shipping', 'mode', 'combinar')}>Frete a combinar</button>
        </div>
        {s.shipping.mode === 'regiao' && (
          <div className="row-4" style={{ marginTop: 12 }}>
            {[['local', 'Floriano'], ['estado', 'Piauí'], ['nordeste', 'Nordeste'], ['outras', 'Outras regiões']].map(([k, label]) => (
              <label key={k} className="field"><span>{label} (R$)</span><input inputMode="decimal" value={money[k]} onChange={(e) => setMoney({ ...money, [k]: e.target.value })} /></label>
            ))}
          </div>
        )}
        <label className="field"><span>Frete grátis acima de (R$) — 0 desliga</span><input inputMode="decimal" value={money.freeAbove} onChange={(e) => setMoney({ ...money, freeAbove: e.target.value })} /></label>
        <p className="muted small">Integração com Correios / Melhor Envio: preparada no código (server/lib/shipping.js), ainda desativada.</p>
      </div>

      <div className="adm-card">
        <h2>Pagamento</h2>
        <div className="checks">
          {[['pix', 'Pix'], ['cartao', 'Cartão'], ['combinar', 'Combinar com a loja']].map(([k, label]) => (
            <label key={k}><input type="checkbox" checked={s.payments[k]} onChange={(e) => up('payments', k, e.target.checked)} /> {label}</label>
          ))}
        </div>
        <label className="field"><span>Aviso mostrado para quem escolhe Pix</span><input value={s.payments.pixKeyHint} onChange={(e) => up('payments', 'pixKeyHint', e.target.value)} /></label>
        <p className="muted small">Pagamento online (Mercado Pago): preparado no código (server/lib/payments.js), ainda desativado.</p>
      </div>

      <div className="adm-card">
        <h2>Estoque</h2>
        <label className="field" style={{ maxWidth: 260 }}><span>Avisar quando o estoque for igual ou menor que</span>
          <input type="number" min="0" max="100" value={s.inventory.lowStockThreshold} onChange={(e) => up('inventory', 'lowStockThreshold', Number(e.target.value) || 0)} />
        </label>
      </div>

      <div className="adm-card">
        <h2>Textos das páginas</h2>
        <p className="muted small">Use linhas começando com “•” para criar listas. Deixe uma linha em branco entre os blocos.</p>
        {[['about', 'Sobre a loja'], ['exchanges', 'Trocas e envios'], ['privacy', 'Política de privacidade']].map(([k, label]) => (
          <label key={k} className="field"><span>{label}</span><textarea rows={7} value={s.pages[k]} onChange={(e) => up('pages', k, e.target.value)} /></label>
        ))}
      </div>

      {msg && <p className={msg.ok ? 'ok-msg' : 'alert'}>{msg.text}</p>}
      <div className="save-bar"><button className="btn" disabled={saving}>{saving ? 'Salvando…' : 'Salvar configurações'}</button></div>
    </form>
  );
}
