import { query } from '../../db/client.js';
import { DEFAULT_SETTINGS } from './defaults.js';

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
function merge(base, over) {
  if (!isObj(base) || !isObj(over)) return over === undefined ? base : over;
  const out = { ...base };
  for (const k of Object.keys(over)) out[k] = merge(base[k], over[k]);
  return out;
}

let cache = null;

export async function getSettings() {
  if (cache) return cache;
  const { rows } = await query('SELECT key, value FROM store_settings');
  cache = merge(DEFAULT_SETTINGS, Object.fromEntries(rows.map((r) => [r.key, r.value])));
  return cache;
}

export async function saveSettings(partial) {
  const current = await getSettings();
  for (const [key, value] of Object.entries(partial)) {
    if (!(key in DEFAULT_SETTINGS) || value === undefined) continue;
    const merged = merge(current[key], value);
    await query(
      `INSERT INTO store_settings (key, value, updated_at) VALUES ($1, $2, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [key, JSON.stringify(merged)]
    );
  }
  cache = null;
  return getSettings();
}

/** O que a loja pública pode ver (nada interno) */
export function publicSettings(s) {
  return {
    store: s.store,
    theme: s.theme,
    pages: s.pages,
    shipping: { mode: s.shipping.mode, freeAbove: s.shipping.freeAbove, pickupNote: s.shipping.pickupNote },
    payments: { pix: s.payments.pix, cartao: s.payments.cartao, combinar: s.payments.combinar, note: s.payments.note },
    integrations: { cepLookup: s.integrations.cepLookup },
  };
}
