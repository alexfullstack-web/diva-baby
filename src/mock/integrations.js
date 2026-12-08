// Integrações PREPARADAS e desligadas na demonstração. Nenhum valor real de frete é inventado.
import { onlyDigits } from './utils.js';

export function regionForCep(cep) {
  const c = onlyDigits(cep);
  if (c.length !== 8) return null;
  if (c.startsWith('648')) return 'local';
  if (c.startsWith('64')) return 'estado';
  const n = Number(c.slice(0, 2));
  return n >= 40 && n <= 65 ? 'nordeste' : 'outras';
}
const REGION = { local: 'Floriano e região', estado: 'Piauí', nordeste: 'Nordeste', outras: 'Demais regiões' };

/** Frete: 'combinar' (padrão) ou tabela por região definida pela loja. Correios / Melhor Envio: ver README. */
export function quoteShipping({ cep, subtotalCents, settings }) {
  const s = settings.shipping;
  const region = regionForCep(cep);
  if (!region) return { error: 'CEP inválido.' };
  if (s.freeAbove > 0 && subtotalCents >= s.freeAbove) return { cents: 0, label: 'Frete grátis', region };
  const value = s.mode === 'tabela' ? s.table?.[region] : null;
  if (value == null) return { cents: null, label: 'Frete a combinar pelo WhatsApp', region };
  return { cents: value, label: `Envio — ${REGION[region]}`, region };
}

/** Consulta de CEP (ViaCEP) — só roda se ligada em Configurações. */
export async function lookupCep(cep) {
  const c = onlyDigits(cep);
  if (c.length !== 8) return { error: 'CEP inválido.' };
  const res = await fetch(`https://viacep.com.br/ws/${c}/json/`);
  const d = await res.json();
  if (d.erro) return { error: 'CEP não encontrado.' };
  return { street: d.logradouro, district: d.bairro, city: d.localidade, state: d.uf };
}
