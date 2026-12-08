// Pagamentos com "provedores" trocáveis. Hoje: 'manual' (combinado pelo WhatsApp).
// Para ativar o Mercado Pago no futuro:
//   1. npm i mercadopago
//   2. defina MP_ACCESS_TOKEN no .env
//   3. implemente createCheckout abaixo (Checkout Pro → preference.create)
//   4. crie a rota POST /api/payments/webhook para atualizar orders.payment_status
// O pedido já tem os campos payment_status e payment_ref prontos para isso.

const providers = {
  manual: {
    async createCheckout() {
      return { type: 'manual' }; // nada a fazer: a loja combina pelo WhatsApp
    },
  },
  mercadopago: {
    async createCheckout(/* { order, items, customer } */) {
      throw new Error('Integração com Mercado Pago ainda não ativada nesta demonstração.');
    },
  },
};

export async function createCheckout({ order, items, customer, settings }) {
  const p = providers[settings.payments.provider] || providers.manual;
  return p.createCheckout({ order, items, customer, settings });
}
