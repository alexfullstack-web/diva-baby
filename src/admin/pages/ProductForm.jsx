import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Upload, Trash2, ArrowUp, Plus, Save, ExternalLink, ImagePlus, FlaskConical } from 'lucide-react';
import { adminApi, clearCache } from '../../services/api.js';
import { useAdminData, PageHeader } from '../AdminApp.jsx';
import { useStore } from '../../hooks/useStore.jsx';
import { Switch } from './Products.jsx';
import { Illustration } from '../../components/store/ProductImage.jsx';
import { Field, Alert, Spinner, Skeleton, ConfirmModal, cx } from '../../components/ui.jsx';
import { moneyInput, parseMoney, sizeLabel } from '../../lib/format.js';

const PRESETS = {
  roupa: ['1', '2', '4', '6', '8', '10', '12'],
  calcado: Array.from({ length: 16 }, (_, i) => String(18 + i)),
  acessorio: ['U'],
};
const EMPTY = {
  name: '', description: '', categoryId: '', gender: 'menina', price: '', promo: '', sizes: [], colors: [{ name: 'Rosa', hex: '#EFA8AC' }],
  images: [], stock: {}, isActive: true, isFeatured: true, isBestseller: false,
};
const sortSizes = (a) => [...a].sort((x, y) => (Number(x) || 999) - (Number(y) || 999));

/** Lê o arquivo, reduz para no máximo 1200px e converte em WebP antes de enviar (imagens leves) */
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 900 / Math.max(img.width, img.height)); // demo: fotos leves, guardadas no navegador
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/webp', 0.78));
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => reject(new Error('Não foi possível ler esta imagem.'));
    img.src = URL.createObjectURL(file);
  });
}

export default function ProductForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const { toast } = useStore();
  const cats = useAdminData(() => adminApi.categories(), []);
  const [f, setF] = useState(id ? null : EMPTY);
  const [meta, setMeta] = useState({});
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [newSize, setNewSize] = useState('');
  const [leave, setLeave] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!id) { setF(EMPTY); return; }
    adminApi.product(id).then((p) => {
      const stock = {};
      p.variants.filter((v) => v.active).forEach((v) => { stock[`${v.size}|${v.color}`] = v.quantity; });
      setF({
        name: p.name, description: p.description, categoryId: p.categoryId, gender: p.gender, price: moneyInput(p.priceCents),
        promo: moneyInput(p.promoPriceCents), sizes: p.sizes, colors: p.colors, images: p.images, stock,
        isActive: p.isActive, isFeatured: p.isFeatured, isBestseller: p.isBestseller,
      });
      setMeta({ slug: p.slug, isSample: p.isSample, sold: p.sold });
      setDirty(false);
    }).catch((e) => setErr(e.message));
  }, [id]);

  const cat = cats.data?.find((c) => c.id === Number(f?.categoryId));
  const total = useMemo(() => (f ? f.sizes.reduce((s, sz) => s + f.colors.reduce((a, c) => a + (f.stock[`${sz}|${c.name}`] || 0), 0), 0) : 0), [f]);
  if (!f) return err ? <Alert type="error">{err}</Alert> : <Skeleton className="h-96" />;

  const upd = (patch) => { setF((x) => ({ ...x, ...patch })); setDirty(true); };
  const setCategory = (cid) => {
    const c = cats.data.find((x) => x.id === Number(cid));
    upd({ categoryId: Number(cid), sizes: f.sizes.length ? f.sizes : PRESETS[c?.kind] || [] });
  };
  const toggleSize = (s) => upd({ sizes: f.sizes.includes(s) ? f.sizes.filter((x) => x !== s) : sortSizes([...f.sizes, s]) });
  const setColor = (i, key, v) => {
    const colors = f.colors.map((c, j) => (j === i ? { ...c, [key]: v } : c));
    if (key !== 'name') return upd({ colors });
    const old = f.colors[i].name; const stock = {};
    Object.entries(f.stock).forEach(([k, q]) => { const [s, c] = k.split('|'); stock[c === old ? `${s}|${v}` : k] = q; });
    const images = f.images.map((im) => (im.color === old ? { ...im, color: v } : im));
    upd({ colors, stock, images });
  };
  const setQty = (s, c, v) => upd({ stock: { ...f.stock, [`${s}|${c}`]: Math.max(0, Math.min(99999, Number(v) || 0)) } });
  const fillAll = () => { const q = Number(prompt('Quantidade para todas as combinações:', '5')); if (q >= 0) { const stock = {}; f.sizes.forEach((s) => f.colors.forEach((c) => { stock[`${s}|${c.name}`] = q; })); upd({ stock }); } };

  const upload = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    setUploading(true); setErr('');
    try {
      for (const file of files) {
        if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new Error('Use imagens PNG, JPG ou WEBP.');
        const { url } = await adminApi.upload(await compressImage(file));
        setF((x) => ({ ...x, images: [...x.images, { url, thumb: null, alt: x.name, color: null }] }));
        setDirty(true);
      }
    } catch (x) { setErr(x.message); } finally { setUploading(false); }
  };
  const moveImg = (i) => { const a = [...f.images]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; upd({ images: a }); };

  const save = async (e) => {
    e.preventDefault(); setErr('');
    const body = {
      name: f.name, description: f.description, categoryId: Number(f.categoryId) || 0, gender: f.gender,
      priceCents: parseMoney(f.price) ?? 0, promoPriceCents: parseMoney(f.promo), sizes: f.sizes,
      colors: f.colors.map((c) => ({ name: c.name.trim(), hex: c.hex })), isActive: f.isActive, isFeatured: f.isFeatured, isBestseller: f.isBestseller,
      images: f.images.map((im) => ({ url: im.url, thumb: im.thumb || null, alt: im.alt || f.name, color: im.color || null })),
      stock: f.sizes.flatMap((s) => f.colors.map((c) => ({ size: s, color: c.name.trim(), quantity: f.stock[`${s}|${c.name}`] || 0 }))),
    };
    setSaving(true);
    try {
      const p = id ? await adminApi.updateProduct(id, body) : await adminApi.createProduct(body);
      clearCache(); setDirty(false);
      toast(id ? 'Produto atualizado' : 'Produto cadastrado');
      if (!id) nav(`/admin/produtos/${p.id}`, { replace: true }); else setMeta((m) => ({ ...m, slug: p.slug }));
    } catch (x) { setErr(x.message); window.scrollTo({ top: 0, behavior: 'smooth' }); } finally { setSaving(false); }
  };

  return (
    <form onSubmit={save} noValidate>
      <button type="button" onClick={() => (dirty ? setLeave(true) : nav('/admin/produtos'))} className="mb-2 inline-flex min-h-10 items-center gap-1 text-sm font-bold text-muted hover:text-brand"><ArrowLeft className="size-4" />Produtos</button>
      <PageHeader title={id ? 'Editar produto' : 'Novo produto'}
        actions={meta.slug && <a href={`/produto/${meta.slug}`} target="_blank" rel="noreferrer" className="btn-ghost btn-sm"><ExternalLink className="size-4" />Ver na loja</a>} />
      {meta.isSample && <Alert type="warning" className="mb-4"><FlaskConical className="mr-1 inline size-4" />Produto de exemplo: troque nome, fotos, preço e estoque pelos dados reais.</Alert>}
      {err && <Alert type="error" className="mb-4">{err}</Alert>}

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <div className="space-y-4">
          <section className="card space-y-4 p-5">
            <h2 className="text-lg">Informações</h2>
            <Field label="Nome *"><input className="input" value={f.name} onChange={(e) => upd({ name: e.target.value })} maxLength={100} required /></Field>
            <Field label="Descrição"><textarea className="input min-h-28 py-3" value={f.description} onChange={(e) => upd({ description: e.target.value })} maxLength={3000} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Categoria *">
                <select className="input" value={f.categoryId} onChange={(e) => setCategory(e.target.value)}><option value="">Escolha…</option>{cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              </Field>
              <Field label="Gênero">
                <select className="input" value={f.gender} onChange={(e) => upd({ gender: e.target.value })}><option value="menina">Menina</option><option value="menino">Menino</option><option value="unissex">Unissex</option></select>
              </Field>
              <Field label="Preço (R$) *"><input className="input" inputMode="decimal" placeholder="129,90" value={f.price} onChange={(e) => upd({ price: e.target.value })} /></Field>
              <Field label="Preço promocional (R$)" hint="Deixe vazio se não estiver em promoção"><input className="input" inputMode="decimal" placeholder="opcional" value={f.promo} onChange={(e) => upd({ promo: e.target.value })} /></Field>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="text-lg">Fotos</h2>
            <p className="text-sm text-muted">A primeira é a capa. Vincule uma foto a uma cor para ela aparecer quando a cliente escolher essa cor. As imagens são reduzidas automaticamente (na demonstração ficam guardadas neste navegador).</p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {f.images.map((im, i) => (
                <div key={im.url + i} className="overflow-hidden rounded-2xl ring-1 ring-line">
                  <div className="relative aspect-[4/5] bg-petal">
                    <img src={im.thumb || im.url} alt="" className="size-full object-cover" />
                    {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold">Capa</span>}
                    <div className="absolute right-1.5 top-1.5 flex gap-1">
                      {i > 0 && <button type="button" onClick={() => moveImg(i)} className="grid size-8 place-items-center rounded-full bg-white/90" aria-label="Mover para frente"><ArrowUp className="size-4 -rotate-90" /></button>}
                      <button type="button" onClick={() => upd({ images: f.images.filter((_, j) => j !== i) })} className="grid size-8 place-items-center rounded-full bg-white/90 text-rose-600" aria-label="Remover foto"><Trash2 className="size-4" /></button>
                    </div>
                  </div>
                  <select className="w-full border-t border-line bg-white px-2 py-2 text-xs font-bold" value={im.color || ''} aria-label="Cor da foto"
                    onChange={(e) => upd({ images: f.images.map((x, j) => (j === i ? { ...x, color: e.target.value || null } : x)) })}>
                    <option value="">Todas as cores</option>{f.colors.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                  </select>
                </div>
              ))}
              {!f.images.length && (
                <div className="overflow-hidden rounded-2xl ring-1 ring-line"><div className="aspect-[4/5]"><Illustration category={cat?.slug} hex={f.colors[0]?.hex} /></div>
                  <p className="p-2 text-center text-xs text-muted">Sem foto: a loja mostra esta ilustração</p></div>
              )}
              <label className={cx('grid aspect-[4/5] cursor-pointer place-items-center rounded-2xl border-2 border-dashed border-rose/60 text-center text-sm font-bold text-brand hover:bg-petal', uploading && 'pointer-events-none opacity-60')}>
                <span className="flex flex-col items-center gap-2">{uploading ? <Spinner /> : <ImagePlus className="size-7" />}{uploading ? 'Enviando…' : 'Adicionar fotos'}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr-only" onChange={upload} />
              </label>
            </div>
          </section>

          <section className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg">Estoque por variação <span className="text-sm font-semibold text-muted">· total {total}</span></h2>
              {f.sizes.length > 0 && <button type="button" className="btn-ghost btn-sm" onClick={fillAll}>Preencher todos</button>}
            </div>
            {!f.sizes.length || !f.colors.length ? <p className="mt-2 text-sm text-muted">Escolha os tamanhos e as cores ao lado.</p> : (
              <div className="mt-3 overflow-x-auto">
                <table className="text-sm">
                  <thead><tr><th className="p-1.5 text-left">Tam.</th>{f.colors.map((c) => <th key={c.name} className="whitespace-nowrap p-1.5"><span className="mr-1 inline-block size-3 rounded-full align-middle ring-1 ring-black/10" style={{ background: c.hex }} />{c.name || '—'}</th>)}</tr></thead>
                  <tbody>
                    {f.sizes.map((s) => (
                      <tr key={s}>
                        <th className="p-1.5 text-left">{sizeLabel(s)}</th>
                        {f.colors.map((c) => {
                          const v = f.stock[`${s}|${c.name}`] || 0;
                          return (
                            <td key={c.name} className="p-1">
                              <input type="number" min="0" inputMode="numeric" value={v} onChange={(e) => setQty(s, c.name, e.target.value)} aria-label={`Estoque tamanho ${s}, ${c.name}`}
                                className={cx('h-11 w-16 rounded-xl border-2 text-center font-bold outline-none focus:border-rose', v === 0 ? 'border-rose-200 bg-rose-50' : v <= 2 ? 'border-amber-200 bg-amber-50' : 'border-line')} />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 text-xs text-muted">Vermelho: sem estoque (aparece desativado na loja) · Amarelo: estoque baixo. Mudanças ficam no registro de movimentações.</p>
              </div>
            )}
          </section>
        </div>

        <div className="space-y-4 lg:sticky lg:top-6">
          <section className="card space-y-3 p-5">
            <h2 className="text-lg">Exibição</h2>
            {[['isActive', 'Ativo na loja'], ['isFeatured', 'Produto em destaque (Novidades)'], ['isBestseller', 'Marcar como mais vendido']].map(([k, label]) => (
              <div key={k} className="flex min-h-11 items-center justify-between gap-3"><span className="font-semibold">{label}</span><Switch checked={f[k]} onChange={(v) => upd({ [k]: v })} label={label} /></div>
            ))}
          </section>

          <section className="card p-5">
            <h2 className="text-lg">Tamanhos</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {[...new Set([...(PRESETS[cat?.kind] || PRESETS.roupa), ...f.sizes])].map((s) => (
                <button type="button" key={s} onClick={() => toggleSize(s)} aria-pressed={f.sizes.includes(s)} className={cx('chip min-w-11 justify-center px-3', f.sizes.includes(s) && 'chip-on')}>{sizeLabel(s)}</button>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <input className="input min-h-11" placeholder="Outro (ex.: RN, P, 14)" value={newSize} onChange={(e) => setNewSize(e.target.value.slice(0, 10))} />
              <button type="button" className="btn-ghost btn-sm" onClick={() => { const v = newSize.trim(); if (v && !f.sizes.includes(v)) { toggleSize(v); setNewSize(''); } }}><Plus className="size-4" /></button>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="text-lg">Cores</h2>
            <div className="mt-2 space-y-2">
              {f.colors.map((c, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input type="color" value={c.hex} onChange={(e) => setColor(i, 'hex', e.target.value.toUpperCase())} className="size-11 shrink-0 cursor-pointer rounded-xl border-0 bg-transparent" aria-label={`Cor ${i + 1}`} />
                  <input className="input min-h-11" value={c.name} onChange={(e) => setColor(i, 'name', e.target.value)} placeholder="Nome da cor" maxLength={40} />
                  {f.colors.length > 1 && <button type="button" onClick={() => upd({ colors: f.colors.filter((_, j) => j !== i) })} className="grid size-10 shrink-0 place-items-center rounded-full text-rose-600 hover:bg-rose-50" aria-label="Remover cor"><Trash2 className="size-4" /></button>}
                </div>
              ))}
            </div>
            <button type="button" className="mt-3 inline-flex min-h-10 items-center gap-1 text-sm font-bold text-brand" onClick={() => upd({ colors: [...f.colors, { name: '', hex: '#AED7C7' }] })}><Plus className="size-4" />Adicionar cor</button>
          </section>

          <button className="btn-primary w-full" disabled={saving}>{saving ? <Spinner /> : <Save className="size-5" />}Salvar produto</button>
          {meta.sold > 0 && <p className="text-center text-xs text-muted">{meta.sold} unidades vendidas deste produto</p>}
        </div>
      </div>
      <ConfirmModal open={leave} onClose={() => setLeave(false)} onConfirm={() => nav('/admin/produtos')} title="Sair sem salvar?" message="As alterações deste produto serão perdidas." confirmLabel="Sair sem salvar" danger />
    </form>
  );
}
