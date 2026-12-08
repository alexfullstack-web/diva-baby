export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function api(path, { method = 'GET', body, signal } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    signal,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* sem corpo */
  }
  if (!res.ok) throw new ApiError(data?.error || 'Algo deu errado. Tente de novo.', res.status, data);
  return data;
}

// Cache simples em memória para as chamadas públicas (navegação mais rápida)
const cache = new Map();
export function cached(path, ttl = 30_000) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.t < ttl) return hit.p;
  const p = api(path).catch((e) => {
    cache.delete(path);
    throw e;
  });
  cache.set(path, { p, t: Date.now() });
  return p;
}
export const clearCache = () => cache.clear();
