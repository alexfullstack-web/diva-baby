// Adapter do Axios que responde com a API simulada (sem rede).
// Para usar uma API real no futuro, basta remover o "adapter" em src/services/api.js.
import { handle } from './handlers.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function mockAdapter(config) {
  await wait(120 + Math.random() * 230); // simula a rede, para os carregamentos aparecerem
  const url = (config.baseURL || '') + config.url + (config.params ? `?${new URLSearchParams(
    Object.entries(config.params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  )}` : '');
  const body = typeof config.data === 'string' ? JSON.parse(config.data || 'null') : config.data;
  try {
    const { status, data } = await handle(config.method || 'get', url, body);
    return { data: structuredClone(data), status, statusText: 'OK', headers: {}, config, request: {} };
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    const err = new Error(e.message);
    err.config = config;
    err.response = { status, data: { error: status === 500 ? 'Erro inesperado na demonstração.' : e.message, details: e.details }, headers: {}, config };
    throw err;
  }
}
