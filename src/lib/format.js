export const brl = (cents) =>
  (Number(cents || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const onlyDigits = (s) => String(s ?? '').replace(/\D/g, '');

export function maskPhone(v) {
  const d = onlyDigits(v).slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
export const fmtPhone = (d) => maskPhone(onlyDigits(d).replace(/^55(?=\d{10,11}$)/, ''));

export function maskCep(v) {
  const d = onlyDigits(v).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/** "129,90" → 12990 ; vazio → null */
export function parseMoney(s) {
  const t = String(s ?? '').trim();
  if (!t) return null;
  const n = Number(t.replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}
export const moneyInput = (c) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));

const TZ = 'America/Fortaleza';
export const fmtDate = (d) => new Date(d).toLocaleDateString('pt-BR', { timeZone: TZ });
export const fmtDateTime = (d) =>
  new Date(d).toLocaleString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

export const orderCode = (n) => `#${String(n).padStart(6, '0')}`;
export const whatsappLink = (number, text = '') =>
  `https://wa.me/${onlyDigits(number)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
export const sizeLabel = (s) => (s === 'U' ? 'Único' : s);

export const STATUS = {
  novo: { label: 'Novo', cls: 'bg-amber-100 text-amber-800', dot: 'bg-amber-400' },
  confirmado: { label: 'Confirmado', cls: 'bg-sky-100 text-sky-800', dot: 'bg-sky-500' },
  separando: { label: 'Separando', cls: 'bg-violet-100 text-violet-800', dot: 'bg-violet-500' },
  enviado: { label: 'Enviado', cls: 'bg-indigo-100 text-indigo-800', dot: 'bg-indigo-500' },
  entregue: { label: 'Entregue', cls: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-500' },
  cancelado: { label: 'Cancelado', cls: 'bg-rose-100 text-rose-800', dot: 'bg-rose-500' },
};
export const PAYMENT = { pix: 'Pix', cartao: 'Cartão', combinar: 'Combinar pagamento' };
export const DELIVERY = { retirada: 'Retirar na loja', envio: 'Envio' };
export const GENDER = { menina: 'Menina', menino: 'Menino', unissex: 'Unissex' };
export const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
