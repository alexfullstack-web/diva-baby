import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Pencil, Trash2, Shirt, Star, Trophy, FlaskConical } from 'lucide-react';
import { adminApi, clearCache } from '../../services/api.js';
import { useAdminData, PageHeader } from '../AdminApp.jsx';
import { useStore } from '../../hooks/useStore.jsx';
import ProductImage from '../../components/store/ProductImage.jsx';
import { ConfirmModal, EmptyState, Skeleton, Alert, cx } from '../../components/ui.jsx';
import { brl } from '../../lib/format.js';

export function Switch({ checked, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={cx('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-mint-dark' : 'bg-gray-300')}>
      <span className={cx('absolute top-1 size-5 rounded-full bg-white shadow transition-all', checked ? 'left-6' : 'left-1')} />
    </button>
  );
}

export default function Products() {
  const { toast } = useStore();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const cats = useAdminData(() => adminApi.categories(), []);
  const list = useAdminData(() => adminApi.products({ q: q || undefined, category: cat || undefined }), [q, cat]);
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);

  const toggle = async (p) => {
    const active = !p.isActive;
    list.setData(list.data.map((x) => (x.id === p.id ? { ...x, isActive: active } : x)));
    try { await adminApi.setProductActive(p.id, active); clearCache(); toast(active ? 'Produto ativado na loja' : 'Produto desativado'); }
    catch (e) { toast(e.message, 'error'); list.reload(); }
  };
  const remove = async () => {
    setBusy(true);
    try { const r = await adminApi.deleteProduct(del.id); clearCache(); toast(r.message); setDel(null); list.reload(); }
    catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Produtos" subtitle={list.data ? `${list.data.length} produtos cadastrados` : ' '}
        actions={<Link to="/admin/produtos/novo" className="btn-primary btn-sm"><Plus className="size-4" />Novo produto</Link>} />
      <Alert type="warning" className="mb-4"><FlaskConical className="mr-1 inline size-4" />Produtos marcados como “exemplo” são fictícios. Edite com os dados reais ou exclua.</Alert>
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
        <label className="relative"><Search className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" /><span className="sr-only">Buscar</span>
          <input className="input pl-11" placeholder="Buscar produto" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select className="input" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria">
          <option value="">Todas as categorias</option>{cats.data?.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
        </select>
      </div>
      {list.error && <Alert type="error">{list.error.message}</Alert>}
      {list.loading && !list.data ? <div className="space-y-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div>
        : list.data?.length === 0 ? <EmptyState icon={Shirt} title="Nenhum produto encontrado" action={<Link className="btn-primary" to="/admin/produtos/novo">Cadastrar produto</Link>} />
          : (
            <ul className="space-y-2">
              {list.data?.map((p) => (
                <li key={p.id} className={cx('card flex items-center gap-3 p-3', !p.isActive && 'opacity-60')}>
                  <Link to={`/admin/produtos/${p.id}`} className="w-16 shrink-0 overflow-hidden rounded-xl"><ProductImage image={p.cover} product={p} /></Link>
                  <div className="min-w-0 flex-1">
                    <Link to={`/admin/produtos/${p.id}`} className="font-bold hover:text-brand">{p.name}</Link>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-muted">{p.categoryName}</span>
                      {p.isSample && <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800">exemplo</span>}
                      {p.isFeatured && <span className="inline-flex items-center gap-1 rounded-full bg-mint/40 px-2 py-0.5 font-bold text-mint-dark"><Star className="size-3" />destaque</span>}
                      {p.isBestseller && <span className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-2 py-0.5 font-bold text-amber-800"><Trophy className="size-3" />mais vendido</span>}
                    </div>
                    <p className="mt-1 text-sm">
                      {p.promoPriceCents != null && <s className="mr-1 text-muted">{brl(p.priceCents)}</s>}<b>{brl(p.finalPriceCents)}</b>
                      <span className={cx('ml-2', p.stock === 0 ? 'font-bold text-rose-600' : p.stock <= 5 ? 'font-bold text-amber-700' : 'text-muted')}>· {p.stock} em estoque</span>
                      <span className="text-muted"> · {p.sold} vendidos</span>
                    </p>
                  </div>
                  <div className="flex flex-col items-center gap-1 sm:flex-row sm:gap-2">
                    <Switch checked={p.isActive} onChange={() => toggle(p)} label={`${p.isActive ? 'Desativar' : 'Ativar'} ${p.name}`} />
                    <div className="flex">
                      <Link to={`/admin/produtos/${p.id}`} className="grid size-10 place-items-center rounded-full hover:bg-petal" aria-label={`Editar ${p.name}`}><Pencil className="size-4" /></Link>
                      <button onClick={() => setDel(p)} className="grid size-10 place-items-center rounded-full text-rose-600 hover:bg-rose-50" aria-label={`Excluir ${p.name}`}><Trash2 className="size-4" /></button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
      <ConfirmModal open={!!del} onClose={() => setDel(null)} onConfirm={remove} busy={busy} danger confirmLabel="Excluir"
        title="Excluir produto?" message={del && `“${del.name}” sairá da loja. Se já tiver pedidos, ele será arquivado (desativado) para manter o histórico.`} />
    </>
  );
}
