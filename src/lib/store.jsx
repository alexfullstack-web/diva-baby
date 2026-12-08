import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { cached } from './api.js';

/* ---------------- Configurações da loja ---------------- */
const SettingsCtx = createContext(null);

export function applyTheme(theme) {
  if (!theme) return;
  const root = document.documentElement.style;
  root.setProperty('--primary', theme.primary);
  root.setProperty('--secondary', theme.secondary);
  root.setProperty('--accent', theme.accent);
  root.setProperty('--bg', theme.background);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.primary);
}

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(null);
  const [categories, setCategories] = useState([]);
  useEffect(() => {
    cached('/settings').then((s) => {
      setSettings(s);
      applyTheme(s.theme);
    });
    cached('/categories').then(setCategories);
  }, []);
  return <SettingsCtx.Provider value={{ settings, categories }}>{children}</SettingsCtx.Provider>;
}
export const useSettings = () => useContext(SettingsCtx);

/* ---------------- Carrinho (salvo no navegador) ---------------- */
const CartCtx = createContext(null);
const KEY = 'divababy_cart_v1';

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(load);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch {
      /* navegador sem armazenamento: o carrinho dura só esta visita */
    }
  }, [items]);

  const key = (i) => `${i.productId}|${i.size}|${i.color}`;

  const add = useCallback((item) => {
    setItems((prev) => {
      const k = key(item);
      const found = prev.find((p) => key(p) === k);
      if (found) {
        return prev.map((p) => (key(p) === k ? { ...p, qty: Math.min(p.qty + item.qty, item.maxQty ?? 20) } : p));
      }
      return [...prev, item];
    });
    setToast({ text: `${item.name} foi para o carrinho 💗`, at: Date.now() });
  }, []);

  const update = useCallback((k, qty) => {
    setItems((prev) => prev.map((p) => (key(p) === k ? { ...p, qty: Math.max(1, Math.min(qty, p.maxQty ?? 20)) } : p)));
  }, []);
  const remove = useCallback((k) => setItems((prev) => prev.filter((p) => key(p) !== k)), []);
  const clear = useCallback(() => setItems([]), []);

  const value = useMemo(() => {
    const count = items.reduce((s, i) => s + i.qty, 0);
    const subtotal = items.reduce((s, i) => s + i.qty * i.priceCents, 0);
    return { items, count, subtotal, add, update, remove, clear, key, toast, setToast };
  }, [items, add, update, remove, clear, toast]);

  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}
export const useCart = () => useContext(CartCtx);
