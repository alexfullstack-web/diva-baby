// Estado global da loja: configurações, categorias, carrinho, favoritos e avisos (toasts).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { storeApi } from '../services/api.js';

const read = (k, fallback) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; }
};
const write = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* navegador sem armazenamento */ }
};

export function applyTheme(t) {
  if (!t) return;
  const map = { primary: '--c-primary', rose: '--c-rose', blush: '--c-blush', mint: '--c-mint', mintDark: '--c-mint-dark', lilac: '--c-lilac', gold: '--c-gold', background: '--c-bg' };
  for (const [k, v] of Object.entries(map)) if (t[k]) document.documentElement.style.setProperty(v, t[k]);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.rose || t.primary);
}

const Ctx = createContext(null);

export function StoreProvider({ children }) {
  const [settings, setSettings] = useState(null);
  const [categories, setCategories] = useState([]);
  const [cart, setCart] = useState(() => read('divababy_cart_v2', []));
  const [favorites, setFavorites] = useState(() => read('divababy_favs_v1', []));
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    storeApi.settings().then((s) => { setSettings(s); applyTheme(s.theme); }).catch(() => {});
    storeApi.categories().then(setCategories).catch(() => {});
  }, []);
  useEffect(() => write('divababy_cart_v2', cart), [cart]);
  useEffect(() => write('divababy_favs_v1', favorites), [favorites]);

  const toast = useCallback((text, type = 'success', action) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-2), { id, text, type, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const addToCart = useCallback((item) => {
    setCart((prev) => {
      const found = prev.find((i) => i.variantId === item.variantId);
      if (found) return prev.map((i) => (i.variantId === item.variantId ? { ...i, quantity: Math.min(i.quantity + item.quantity, item.maxQty) } : i));
      return [...prev, item];
    });
  }, []);
  const setQty = useCallback((variantId, q) =>
    setCart((prev) => prev.map((i) => (i.variantId === variantId ? { ...i, quantity: Math.max(1, Math.min(q, i.maxQty || 20)) } : i))), []);
  const removeFromCart = useCallback((variantId) => setCart((prev) => prev.filter((i) => i.variantId !== variantId)), []);
  const clearCart = useCallback(() => setCart([]), []);
  /** Ajusta o carrinho com a resposta de /cart/validate (estoque e preço atuais) */
  const syncCart = useCallback((lines, problems) => {
    setCart((prev) => prev.flatMap((i) => {
      const p = problems.find((x) => x.variantId === i.variantId);
      if (p) return p.available > 0 ? [{ ...i, quantity: Math.min(i.quantity, p.available), maxQty: p.available }] : [];
      const l = lines.find((x) => x.variantId === i.variantId);
      return [l ? { ...i, priceCents: l.unitPriceCents } : i];
    }));
  }, []);

  const toggleFavorite = useCallback((id) =>
    setFavorites((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id])), []);

  const value = useMemo(() => ({
    settings, categories, toasts, toast,
    cart, cartCount: cart.reduce((s, i) => s + i.quantity, 0), subtotal: cart.reduce((s, i) => s + i.quantity * i.priceCents, 0),
    addToCart, setQty, removeFromCart, clearCart, syncCart,
    favorites, toggleFavorite, isFavorite: (id) => favorites.includes(id),
  }), [settings, categories, toasts, toast, cart, addToCart, setQty, removeFromCart, clearCart, syncCart, favorites, toggleFavorite]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);

/** Carrega dados assíncronos com estados de carregamento e erro */
export function useAsync(fn, deps = []) {
  const [state, set] = useState({ data: null, error: null, loading: true });
  const run = useCallback(() => {
    set((s) => ({ ...s, loading: true, error: null }));
    return fn()
      .then((data) => set({ data, error: null, loading: false }))
      .catch((error) => set({ data: null, error, loading: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { run(); }, [run]);
  return { ...state, reload: run, setData: (data) => set((s) => ({ ...s, data })) };
}
