import { query } from '../db.js';
import { DEFAULT_SETTINGS } from './defaults.js';

function isObj(v) {
  return v && typeof v === 'object' && !Array.isArray(v);
}
function deepMerge(base, over) {
  if (!isObj(base) || !isObj(over)) return over === undefined ? base : over;
  const out = { ...base };
  for (const k of Object.keys(over)) out[k] = deepMerge(base[k], over[k]);
  return out;
}

let cache = null;

export async function getSettings() {
  if (cache) return cache;
  const { rows } = await query('SELECT key, value FROM settings');
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  cache = deepMerge(DEFAULT_SETTINGS, stored);
  return cache;
}

export async function saveSettings(partial) {
  for (const [key, value] of Object.entries(partial)) {
    if (!(key in DEFAULT_SETTINGS)) continue;
    await query(
      `INSERT INTO settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [key, JSON.stringify(value)]
    );
  }
  cache = null;
  return getSettings();
}

// Só o que a loja pública pode ver
export function publicSettings(s) {
  return {
    store: s.store,
    theme: s.theme,
    banners: s.banners,
    pages: s.pages,
    shipping: { mode: s.shipping.mode, freeAbove: s.shipping.freeAbove },
    payments: { pix: s.payments.pix, cartao: s.payments.cartao, combinar: s.payments.combinar, pixKeyHint: s.payments.pixKeyHint },
  };
}
