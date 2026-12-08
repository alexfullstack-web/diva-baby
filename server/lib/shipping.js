// Cálculo de frete com "provedores" trocáveis.
// Hoje: tabela simples por região do CEP (ou "a combinar").
// Para integrar Melhor Envio / Correios depois, implemente um novo provedor
// com a mesma assinatura: quote({ cep, items, settings }) => { cents, label, days }.

const NORDESTE_PREFIXES = ['4', '5', '6']; // 40-65: BA, SE, PE, AL, PB, RN, CE, PI, MA (aprox.)

export function cleanCep(cep) {
  return String(cep || '').replace(/\D/g, '').slice(0, 8);
}

export function regionForCep(cep) {
  const c = cleanCep(cep);
  if (c.length !== 8) return null;
  if (c.startsWith('648')) return 'local';
  if (c.startsWith('64')) return 'estado';
  // 60-63 CE, 65 MA, 49 SE, 40-48 BA, 50-56 PE, 57 AL, 58 PB, 59 RN.
  // 66-69 é Norte (PA, AP, AM, RR, AC) → "outras".
  const two = Number(c.slice(0, 2));
  if (two >= 66 && two <= 69) return 'outras';
  if (NORDESTE_PREFIXES.includes(c[0])) return 'nordeste';
  return 'outras';
}

const REGION_LABEL = {
  local: 'Floriano-PI',
  estado: 'Piauí',
  nordeste: 'Nordeste',
  outras: 'Demais regiões',
};

const providers = {
  tabela: {
    async quote({ cep, subtotalCents, settings }) {
      const s = settings.shipping;
      if (s.mode === 'combinar') {
        return { cents: null, label: 'Frete a combinar pelo WhatsApp', days: null };
      }
      const region = regionForCep(cep);
      if (!region) return { error: 'CEP inválido' };
      if (s.freeAbove > 0 && subtotalCents >= s.freeAbove) {
        return { cents: 0, label: `Frete grátis (${REGION_LABEL[region]})`, region };
      }
      return {
        cents: s.table[region],
        label: `Envio — ${REGION_LABEL[region]}`,
        region,
      };
    },
  },
  // Exemplo de onde entraria a integração real (desativado):
  // melhorenvio: { async quote({ cep, items, settings }) { /* POST https://melhorenvio.com.br/api/v2/me/shipment/calculate */ } },
};

export async function quoteShipping({ cep, subtotalCents, settings, items }) {
  const provider = providers[settings.shipping.provider] || providers.tabela;
  return provider.quote({ cep, subtotalCents, settings, items });
}
