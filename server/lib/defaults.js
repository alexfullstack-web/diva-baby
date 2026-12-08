// Configurações padrão da loja. Tudo aqui pode ser alterado pelo painel (Configurações).
export const DEFAULT_SETTINGS = {
  store: {
    name: 'Diva Baby',
    tagline: 'Moda infantil com carinho, de Floriano para todo o Brasil',
    instagram: 'diva.baby',
    // NÚMERO FICTÍCIO — troque no painel (Configurações) pelo WhatsApp real da loja.
    // Formato: 55 + DDD + número, só dígitos.
    whatsapp: '5500000000000',
    email: '',
    hours: 'Segunda a sexta, 8h às 18h · Sábado, 8h às 13h',
    address: {
      street: 'Rua Castro Alves, 696',
      district: 'Centro',
      city: 'Floriano',
      state: 'PI',
      cep: '64800-000',
    },
    logoUrl: '',
  },
  theme: {
    primary: '#e8789a',   // rosa
    secondary: '#7cc5c9', // azul água
    accent: '#ffd27a',    // amarelo suave
    background: '#fffaf7',
  },
  banners: [
    {
      title: 'Coleção Verão Encantado',
      subtitle: 'Vestidos leves e moda praia para brincar o dia todo',
      cta: 'Ver novidades',
      link: '/produtos?tag=novidades',
      imageUrl: '',
      color: '#ffd6e0',
    },
    {
      title: 'Enviamos para todo o Brasil',
      subtitle: 'Ou retire na loja, em Floriano-PI',
      cta: 'Como funciona',
      link: '/trocas-e-envios',
      imageUrl: '',
      color: '#d4f0f0',
    },
  ],
  pages: {
    about:
      'A Diva Baby nasceu em Floriano-PI com um propósito simples: vestir os pequenos com conforto, delicadeza e muita alegria.\n\nSelecionamos cada peça pensando no dia a dia das crianças — tecidos macios, acabamento caprichado e modelos que encantam.\n\nVisite a nossa loja na Rua Castro Alves, 696, ou compre por aqui e receba em casa, em qualquer lugar do Brasil.',
    exchanges:
      'Trocas\n• Você tem até 30 dias após o recebimento para trocar tamanho ou modelo.\n• A peça precisa estar sem uso, com etiqueta e na embalagem original.\n• Para pedir a troca, chame a gente no WhatsApp com o número do pedido.\n\nEnvios\n• Enviamos para todo o Brasil.\n• O pedido é separado em até 2 dias úteis após a confirmação do pagamento.\n• Você recebe o código de rastreio pelo WhatsApp.\n\nRetirada na loja\n• Retire sem custo na Rua Castro Alves, 696 — Floriano-PI, no horário de funcionamento.',
    privacy:
      'Usamos seus dados (nome, telefone e endereço) somente para processar e entregar o seu pedido e para falar com você sobre ele. Não vendemos nem compartilhamos seus dados com terceiros, exceto com a transportadora quando há envio. Você pode pedir a qualquer momento, pelo WhatsApp, para ver, corrigir ou apagar seus dados.',
  },
  shipping: {
    // 'regiao' = tabela simples por região do CEP | 'combinar' = frete combinado pelo WhatsApp
    mode: 'regiao',
    provider: 'tabela', // futuro: 'melhorenvio' | 'correios'
    table: {
      local: 10_00,     // Floriano (CEP 648xx)
      estado: 18_00,    // Piauí (CEP 640xx–649xx)
      nordeste: 28_00,  // demais estados do Nordeste
      outras: 38_00,    // demais regiões
    },
    freeAbove: 299_00,  // frete grátis acima de (0 = desligado)
  },
  payments: {
    pix: true,
    cartao: true,
    combinar: true,
    provider: 'manual', // futuro: 'mercadopago'
    pixKeyHint: 'Enviamos a chave Pix pelo WhatsApp ao confirmar o pedido.',
  },
  inventory: {
    lowStockThreshold: 2,
  },
};

export const ORDER_STATUSES = ['novo', 'confirmado', 'separando', 'enviado', 'entregue', 'cancelado'];
export const STATUS_LABEL = {
  novo: 'Novo',
  confirmado: 'Confirmado',
  separando: 'Separando',
  enviado: 'Enviado',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};
// Status em que a venda já conta como confirmada (estoque baixado)
export const DEDUCTED_STATUSES = ['confirmado', 'separando', 'enviado', 'entregue'];

export const PAYMENT_LABEL = { pix: 'Pix', cartao: 'Cartão', combinar: 'A combinar' };
export const DELIVERY_LABEL = { retirada: 'Retirar na loja (Floriano)', envio: 'Envio' };
