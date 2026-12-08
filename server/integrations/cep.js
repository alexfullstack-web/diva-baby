// CONSULTA DE CEP — preparada, desligada por padrão (settings.integrations.cepLookup = false).
// Quando ligada, a API consulta o ViaCEP pelo servidor e devolve o endereço para preencher o checkout.
import { onlyDigits } from '../utils/http.js';

export async function lookupCep(cep) {
  const c = onlyDigits(cep);
  if (c.length !== 8) return { error: 'CEP inválido.' };
  const res = await fetch(`https://viacep.com.br/ws/${c}/json/`, { signal: AbortSignal.timeout(4000) });
  const d = await res.json();
  if (d.erro) return { error: 'CEP não encontrado.' };
  return { street: d.logradouro, district: d.bairro, city: d.localidade, state: d.uf };
}
