// Componentes visuais reutilizados pela loja e pelo painel.
import { useEffect, useRef } from 'react';
import { X, CheckCircle2, AlertCircle, Info, Loader2 } from 'lucide-react';
import { brl, STATUS } from '../lib/format.js';

export const cx = (...a) => a.filter(Boolean).join(' ');

export function Spinner({ className = 'size-5' }) {
  return <Loader2 className={cx('animate-spin', className)} aria-hidden />;
}

export function Skeleton({ className = '' }) {
  return <div className={cx('skeleton', className)} aria-hidden />;
}

export function Price({ product, size = 'md' }) {
  const big = size === 'lg';
  return (
    <div className="flex flex-wrap items-baseline gap-x-2">
      {product.promoPriceCents != null && (
        <s className={cx('text-muted', big ? 'text-base' : 'text-xs')}>{brl(product.priceCents)}</s>
      )}
      <strong className={cx('whitespace-nowrap font-extrabold text-brand', big ? 'text-3xl' : 'text-base')}>{brl(product.finalPriceCents)}</strong>
      {big && product.discountPercent > 0 && (
        <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">-{product.discountPercent}%</span>
      )}
    </div>
  );
}

export function QtyStepper({ value, onChange, min = 1, max = 20, small, label = 'Quantidade' }) {
  const s = small ? 'size-9' : 'size-11';
  return (
    <div className="inline-flex items-center rounded-full border-2 border-line bg-white" role="group" aria-label={label}>
      <button type="button" className={cx(s, 'grid place-items-center text-xl font-bold text-brand disabled:text-line')} onClick={() => onChange(value - 1)} disabled={value <= min} aria-label="Diminuir">−</button>
      <span className="min-w-7 text-center font-extrabold" aria-live="polite">{value}</span>
      <button type="button" className={cx(s, 'grid place-items-center text-xl font-bold text-brand disabled:text-line')} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label="Aumentar">+</button>
    </div>
  );
}

export function StatusBadge({ status }) {
  const s = STATUS[status] || { label: status, cls: 'bg-gray-100', dot: 'bg-gray-400' };
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold', s.cls)}>
      <span className={cx('size-1.5 rounded-full', s.dot)} />{s.label}
    </span>
  );
}

export function StockBadge({ quantity, threshold = 2 }) {
  if (quantity <= 0) return <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700">Esgotado</span>;
  if (quantity <= threshold) return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">Baixo · {quantity}</span>;
  return <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">{quantity}</span>;
}

export function Modal({ open, onClose, title, children, footer, size = 'md' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-50 grid place-items-end bg-ink/40 backdrop-blur-[2px] sm:place-items-center" onClick={onClose}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className={cx('animate-fade-up max-h-[90vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl outline-none sm:rounded-3xl', size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-md')}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <h3 className="text-xl">{title}</h3>
          <button className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-petal" onClick={onClose} aria-label="Fechar"><X className="size-5" /></button>
        </div>
        {children}
        {footer && <div className="mt-5 flex flex-wrap justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmModal({ open, title, message, confirmLabel = 'Confirmar', danger, busy, onConfirm, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title={title}
      footer={<>
        <button className="btn-ghost btn-sm" onClick={onClose}>Voltar</button>
        <button className={cx('btn-sm', danger ? 'btn bg-rose-600 text-white' : 'btn-primary')} onClick={onConfirm} disabled={busy}>
          {busy && <Spinner className="size-4" />}{confirmLabel}
        </button>
      </>}>
      <p className="text-muted">{message}</p>
    </Modal>
  );
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center px-4 py-14 text-center">
      <div className="relative mb-4 grid size-24 place-items-center rounded-full bg-petal">
        <span className="absolute -right-1 top-2 size-5 rounded-full bg-mint/70" />
        <span className="absolute bottom-1 left-0 size-3 rounded-full bg-lilac" />
        {Icon && <Icon className="size-10 text-rose" strokeWidth={1.6} />}
      </div>
      <h2 className="text-xl">{title}</h2>
      {text && <p className="mt-1 max-w-sm text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Alert({ type = 'info', children, className = '' }) {
  const t = {
    info: ['bg-sky-50 text-sky-900', Info],
    success: ['bg-emerald-50 text-emerald-900', CheckCircle2],
    error: ['bg-rose-50 text-rose-900', AlertCircle],
    warning: ['bg-amber-50 text-amber-900', AlertCircle],
  }[type];
  const Icon = t[1];
  return (
    <div role={type === 'error' ? 'alert' : 'status'} className={cx('flex gap-2.5 rounded-2xl px-4 py-3 text-sm font-semibold', t[0], className)}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

export function Toasts({ toasts }) {
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={cx('animate-fade-up pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl px-4 py-3 text-sm font-bold text-white shadow-xl',
          t.type === 'error' ? 'bg-rose-600' : 'bg-ink')}>
          {t.type === 'error' ? <AlertCircle className="size-5 shrink-0" /> : <CheckCircle2 className="size-5 shrink-0 text-mint" />}
          <span>{t.text}</span>
          {t.action}
        </div>
      ))}
    </div>
  );
}

export function Field({ label, error, children, hint, className = '' }) {
  // A mensagem de erro fica fora do <label> para não mudar o nome do campo em leitores de tela
  return (
    <div className={className}>
      <label className="block">
        <span className="label">{label}</span>
        {children}
      </label>
      {hint && !error && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-xs font-bold text-rose-600" role="alert">{error}</span>}
    </div>
  );
}
