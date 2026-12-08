// Cliente HTTP (Axios). Todas as chamadas passam por aqui.
// DEMONSTRAÇÃO: não existe backend. O "adapter" abaixo responde com a API simulada (src/mock),
// que guarda os dados no próprio navegador. Para ligar uma API real, remova a linha `adapter`.
import axios from 'axios';
import { mockAdapter } from '../mock/adapter.js';

export const api = axios.create({ baseURL: '/api', timeout: 20000, adapter: mockAdapter });

// Converte erros em mensagens legíveis para a interface
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const data = err.response?.data;
    const e = new Error(
      data?.error || (err.code === 'ECONNABORTED' ? 'A conexão demorou demais. Tente de novo.' : 'Não foi possível conectar. Verifique a internet.')
    );
    e.status = err.response?.status;
    e.details = data?.details;
    return Promise.reject(e);
  }
);

const get = (url, params) => api.get(url, { params }).then((r) => r.data);
const post = (url, body) => api.post(url, body).then((r) => r.data);
const put = (url, body) => api.put(url, body).then((r) => r.data);
const patch = (url, body) => api.patch(url, body).then((r) => r.data);
const del = (url) => api.delete(url).then((r) => r.data);

// Cache curto para as consultas públicas (navegação mais rápida)
const cache = new Map();
function cached(key, fn, ttl = 30_000) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttl) return hit.p;
  const p = fn().catch((e) => { cache.delete(key); throw e; });
  cache.set(key, { p, t: Date.now() });
  return p;
}
export const clearCache = () => cache.clear();

export const storeApi = {
  settings: () => cached('settings', () => get('/settings')),
  categories: () => cached('categories', () => get('/categories')),
  banners: () => cached('banners', () => get('/banners')),
  products: (params) => cached(`p:${JSON.stringify(params)}`, () => get('/products', params)),
  product: (slug) => cached(`p:${slug}`, () => get(`/products/${slug}`), 10_000),
  validateCart: (items) => post('/cart/validate', { items }),
  quoteShipping: (cep, subtotalCents) => post('/shipping/quote', { cep, subtotalCents }),
  lookupCep: (cep) => get(`/cep/${cep}`),
  createOrder: (body) => post('/orders', body),
  lookupOrder: (number, phone) => post('/orders/lookup', { number, phone }),
};

export const authApi = {
  login: (email, password) => post('/auth/login', { email, password }),
  logout: () => post('/auth/logout'),
  me: () => get('/auth/me'),
  session: () => get('/auth/session').then((r) => r.user),
  forgot: (email) => post('/auth/forgot-password', { email }),
  reset: (token, password) => post('/auth/reset-password', { token, password }),
};

export const adminApi = {
  dashboard: () => get('/admin/dashboard'),
  categories: () => get('/admin/categories'),
  products: (params) => get('/admin/products', params),
  product: (id) => get(`/admin/products/${id}`),
  createProduct: (body) => post('/admin/products', body),
  updateProduct: (id, body) => put(`/admin/products/${id}`, body),
  setProductActive: (id, active) => patch(`/admin/products/${id}/active`, { active }),
  deleteProduct: (id) => del(`/admin/products/${id}`),
  orders: (params) => get('/admin/orders', params),
  order: (id) => get(`/admin/orders/${id}`),
  setOrderStatus: (id, status, note) => patch(`/admin/orders/${id}/status`, { status, note }),
  inventory: (params) => get('/admin/inventory', params),
  adjustStock: (body) => post('/admin/inventory/adjust', body),
  movements: (params) => get('/admin/inventory/movements', params),
  customers: (params) => get('/admin/customers', params),
  customer: (id) => get(`/admin/customers/${id}`),
  anonymizeCustomer: (id) => post(`/admin/customers/${id}/anonymize`),
  applyRetention: () => post('/admin/customers/retention'),
  settings: () => get('/admin/settings'),
  saveSettings: (body) => put('/admin/settings', body),
  banners: () => get('/admin/banners'),
  createBanner: (b) => post('/admin/banners', b),
  updateBanner: (id, b) => put(`/admin/banners/${id}`, b),
  deleteBanner: (id) => del(`/admin/banners/${id}`),
  upload: (dataUrl) => post('/admin/uploads', { dataUrl }),
  audit: () => get('/admin/audit'),
  resetDemo: () => post('/admin/demo/reset'),
};
