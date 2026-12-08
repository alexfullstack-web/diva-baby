// Configurações padrão. Tudo é editável no painel (Configurações) e fica em store_settings.
export const DEFAULT_SETTINGS = {
  store: {
    name: 'Diva Baby',
    tagline: 'Moda infantil, enxoval & kids',
    // NÚMERO FICTÍCIO (DDD 00 não existe). Troque no painel pelo WhatsApp real da loja.
    whatsapp: '5500000000000',
    instagram: 'diva.baby',
    email: '',
    hours: 'Horário a confirmar com a loja',
    address: { street: 'Rua Castro Alves, 696', district: '', city: 'Floriano', state: 'PI', cep: '' },
    logoUrl: '/brand/logo.png',
  },
  // Cores tiradas do logotipo
  theme: {
    primary: '#D9737B',   // rosa escuro — botões e preços
    rose: '#EFA8AC',      // rosa do logo
    blush: '#EFC4C6',     // rosa claro
    mint: '#AED7C7',      // menta da borboleta
    mintDark: '#5E9E8A',  // menta escuro — confirmações
    lilac: '#D9CDEB',     // lilás suave
    gold: '#C4A464',      // dourado discreto
    background: '#FFFCFA',
  },
  pages: {
    about:
      'A Diva Baby é uma loja de moda infantil, enxoval e kids em Floriano-PI.\n\nAqui você encontra vestidos, calçados, acessórios e moda praia para os pequenos — e pode comprar pelo site, receber em casa ou retirar na loja.',
    exchanges:
      'Este texto é um modelo e deve ser revisado pela loja.\n\n• Informe o prazo para pedir troca ou devolução.\n• Explique em que condições a peça deve estar (sem uso, com etiqueta).\n• Diga como solicitar: pelo WhatsApp, com o número do pedido.',
    shipping:
      'Enviamos para todo o Brasil.\n\n• Retirada na loja: Rua Castro Alves, 696 — Floriano-PI, sem custo.\n• Envio: o valor do frete é combinado pelo WhatsApp depois do pedido.\n• O código de rastreio é enviado pelo WhatsApp.',
    privacy:
      'Usamos seu nome, telefone e endereço somente para processar e entregar o seu pedido e falar com você sobre ele. Não vendemos seus dados. Compartilhamos o endereço apenas com a transportadora, quando há envio.\n\nVocê pode pedir pelo WhatsApp, a qualquer momento, para ver, corrigir ou apagar seus dados. Dados de clientes sem compras por um longo período são anonimizados automaticamente pela loja.',
    contact: 'Fale com a gente pelo WhatsApp ou visite a loja em Floriano-PI.',
  },
  shipping: {
    // 'combinar': frete combinado no WhatsApp | 'tabela': valores por região definidos pela loja
    mode: 'combinar',
    provider: 'manual', // futuro: 'melhorenvio' | 'correios'
    table: { local: null, estado: null, nordeste: null, outras: null }, // centavos; nenhum valor inventado
    freeAbove: 0,
    pickupNote: 'Retire sem custo na loja, em Floriano-PI.',
  },
  payments: {
    pix: true,
    cartao: true,
    combinar: true,
    provider: 'manual', // futuro: 'mercadopago'
    note: 'O pagamento é combinado com a loja pelo WhatsApp. Nenhum valor é cobrado no site.',
  },
  inventory: { lowStockThreshold: 2 },
  privacy: { retentionMonths: 24 },
  integrations: { cepLookup: false }, // consulta automática de CEP (ViaCEP) — desligada na demonstração
};

export const ORDER_STATUSES = ['novo', 'confirmado', 'separando', 'enviado', 'entregue', 'cancelado'];
export const DEDUCTED_STATUSES = ['confirmado', 'separando', 'enviado', 'entregue'];
export const STATUS_LABEL = {
  novo: 'Novo', confirmado: 'Confirmado', separando: 'Separando',
  enviado: 'Enviado', entregue: 'Entregue', cancelado: 'Cancelado',
};
export const PAYMENT_LABEL = { pix: 'Pix', cartao: 'Cartão', combinar: 'Combinar pagamento' };
export const DELIVERY_LABEL = { retirada: 'Retirar na loja — Floriano', envio: 'Envio para o endereço informado' };
