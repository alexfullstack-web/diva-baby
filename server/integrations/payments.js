// PAGAMENTOS — nenhuma cobrança é feita na demonstração.
// Provedor 'manual': Pix, cartão ou "combinar" são acertados pelo WhatsApp.
//
// Para ativar o Mercado Pago (Checkout Pro / Pix):
//   1. npm i mercadopago
//   2. MP_ACCESS_TOKEN e MP_WEBHOOK_SECRET no .env
//   3. implemente createCheckout abaixo (preference.create com os itens do pedido,
//      external_reference = número do pedido, notification_url = /api/payments/webhook)
//   4. crie a rota do webhook: valide a assinatura, consulte o pagamento e grave
//      orders.payment_status ('aprovado') e orders.payment_ref (id da transação).
const providers = {
  manual: { async createCheckout() { return { type: 'manual' }; } },
  mercadopago: {
    async createCheckout() {
      throw new Error('Mercado Pago ainda não ativado nesta demonstração.');
    },
  },
};

export function createCheckout({ order, items, settings }) {
  const p = providers[settings.payments.provider] || providers.manual;
  return p.createCheckout({ order, items, settings });
}
