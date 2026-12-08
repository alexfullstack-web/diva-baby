// FRETE — provedores trocáveis. Nenhum valor real é inventado.
// mode 'combinar' → frete a combinar pelo WhatsApp (padrão da demonstração).
// mode 'tabela'   → valores por região que a PRÓPRIA LOJA cadastra no painel.
// Para Correios / Melhor Envio: implemente um provedor com a mesma assinatura
//   quote({ cep, subtotalCents, items, settings }) → { cents, label, deadline? } | { error }
// e mude settings.shipping.provider. As credenciais ficam no .env (MELHOR_ENVIO_TOKEN etc.).
import { onlyDigits } from '../utils/http.js';

export function regionForCep(cep) {
  const c = onlyDigits(cep);
  if (c.length !== 8) return null;
  if (c.startsWith('648')) return 'local'; // região de Floriano
  if (c.startsWith('64')) return 'estado'; // Piauí
  const n = Number(c.slice(0, 2));
  if (n >= 40 && n <= 65) return 'nordeste';
  return 'outras';
}

const REGION = { local: 'Floriano e região', estado: 'Piauí', nordeste: 'Nordeste', outras: 'Demais regiões' };

const providers = {
  manual: {
    async quote({ cep, subtotalCents, settings }) {
      const s = settings.shipping;
      const region = regionForCep(cep);
      if (!region) return { error: 'CEP inválido.' };
      if (s.freeAbove > 0 && subtotalCents >= s.freeAbove) return { cents: 0, label: 'Frete grátis', region };
      const value = s.mode === 'tabela' ? s.table?.[region] : null;
      if (value == null) return { cents: null, label: 'Frete a combinar pelo WhatsApp', region };
      return { cents: value, label: `Envio — ${REGION[region]}`, region };
    },
  },
  melhorenvio: {
    async quote() {
      // POST https://melhorenvio.com.br/api/v2/me/shipment/calculate  (Authorization: Bearer MELHOR_ENVIO_TOKEN)
      return { error: 'Integração com Melhor Envio ainda não ativada.' };
    },
  },
  correios: {
    async quote() {
      // API de preços dos Correios (contrato + token CWS)
      return { error: 'Integração com Correios ainda não ativada.' };
    },
  },
};

export function quoteShipping(args) {
  const p = providers[args.settings.shipping.provider] || providers.manual;
  return p.quote(args);
}
