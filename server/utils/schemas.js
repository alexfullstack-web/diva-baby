// Validação de tudo o que entra na API (zod). O frontend valida também, mas o servidor é quem decide.
import { z } from 'zod';

const digits = (s) => String(s ?? '').replace(/\D/g, '');
const text = (min, max, msg) => z.string().trim().min(min, msg).max(max);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor no formato #RRGGBB');
const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');

export const phone = z.string().transform(digits)
  .refine((d) => d.length === 10 || d.length === 11, 'Telefone com DDD inválido');
export const cep = z.string().transform(digits).refine((d) => d.length === 8, 'CEP deve ter 8 números');

export const cartItems = z.array(z.object({
  variantId: z.number().int().positive(),
  quantity: z.number().int().min(1, 'Quantidade mínima é 1').max(20, 'Máximo de 20 por item'),
})).min(1, 'Seu carrinho está vazio').max(40);

export const orderSchema = z.object({
  customer: z.object({ name: text(3, 80, 'Informe o nome completo'), phone }),
  delivery: z.object({
    method: z.enum(['retirada', 'envio'], { message: 'Escolha a forma de entrega' }),
    address: z.object({
      cep,
      state: z.string().trim().toUpperCase().refine((s) => UFS.includes(s), 'Estado (UF) inválido'),
      city: text(2, 80, 'Informe a cidade'),
      district: text(2, 80, 'Informe o bairro'),
      street: text(3, 120, 'Informe a rua'),
      number: text(1, 20, 'Informe o número'),
      complement: z.string().trim().max(80).optional().default(''),
    }).optional(),
  }),
  payment: z.enum(['pix', 'cartao', 'combinar'], { message: 'Escolha a forma de pagamento' }),
  items: cartItems,
  notes: z.string().trim().max(500).optional().default(''),
  consent: z.literal(true, { message: 'É preciso aceitar a política de privacidade' }),
}).refine((o) => o.delivery.method !== 'envio' || !!o.delivery.address, {
  message: 'Informe o endereço de entrega', path: ['delivery', 'address'],
});

export const productSchema = z.object({
  name: text(2, 100, 'Nome do produto muito curto'),
  description: z.string().trim().max(3000).default(''),
  categoryId: z.number({ message: 'Escolha a categoria' }).int().positive('Escolha a categoria'),
  gender: z.enum(['menina', 'menino', 'unissex']),
  priceCents: z.number({ message: 'Informe o preço' }).int().min(1, 'Informe o preço').max(10_000_00),
  promoPriceCents: z.number().int().min(1).max(10_000_00).nullable().optional(),
  sizes: z.array(text(1, 10)).min(1, 'Escolha ao menos um tamanho').max(24),
  colors: z.array(z.object({ name: text(1, 40, 'Dê nome à cor'), hex })).min(1, 'Cadastre ao menos uma cor').max(12),
  images: z.array(z.object({
    url: z.string().trim().min(1).max(2000),
    thumb: z.string().trim().max(2000).nullable().optional(),
    alt: z.string().trim().max(200).optional(),
    color: z.string().trim().max(40).nullable().optional(),
  })).max(12).default([]),
  stock: z.array(z.object({ size: z.string(), color: z.string(), quantity: z.number().int().min(0).max(99999) })).default([]),
  isActive: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  isBestseller: z.boolean().default(false),
}).refine((p) => p.promoPriceCents == null || p.promoPriceCents < p.priceCents, {
  message: 'O preço promocional precisa ser menor que o preço normal', path: ['promoPriceCents'],
}).refine((p) => new Set(p.colors.map((c) => c.name.toLowerCase())).size === p.colors.length, {
  message: 'Há cores com o mesmo nome', path: ['colors'],
});

export const adjustSchema = z.object({
  variantId: z.number().int().positive(),
  mode: z.enum(['entrada', 'saida', 'definir']),
  quantity: z.number().int().min(0).max(99999),
  note: text(3, 200, 'Explique o motivo do ajuste (mín. 3 letras)'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('E-mail inválido'),
  password: z.string().min(1, 'Informe a senha').max(200),
});
export const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email('E-mail inválido') });
export const resetSchema = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(8, 'A senha precisa ter ao menos 8 caracteres').max(200)
    .refine((s) => /[A-Za-z]/.test(s) && /\d/.test(s), 'Use letras e números na senha'),
});

export const bannerSchema = z.object({
  title: text(2, 80, 'Título do banner'),
  subtitle: z.string().trim().max(160).default(''),
  ctaLabel: z.string().trim().max(30).default(''),
  ctaLink: z.string().trim().max(200).regex(/^\//, 'O link deve começar com /').default('/'),
  imageUrl: z.string().trim().max(2000).nullable().optional(),
  background: hex.default('#FBE3E4'),
  active: z.boolean().default(true),
  sort: z.number().int().min(0).max(100).default(0),
});

const money = z.number().int().min(0).max(100_000_00).nullable();
export const settingsSchema = z.object({
  store: z.object({
    name: text(2, 60, 'Nome da loja'),
    tagline: z.string().trim().max(140),
    whatsapp: z.string().transform(digits).refine((d) => d.length >= 12 && d.length <= 13, 'WhatsApp: 55 + DDD + número'),
    instagram: z.string().trim().max(40).transform((s) => s.replace(/^@/, '')),
    email: z.union([z.literal(''), z.string().trim().email('E-mail inválido')]),
    hours: z.string().trim().max(200),
    address: z.object({
      street: z.string().trim().max(120), district: z.string().trim().max(80), city: z.string().trim().max(80),
      state: z.string().trim().max(2), cep: z.string().trim().max(9),
    }),
    logoUrl: z.string().trim().max(2000),
  }).partial().optional(),
  theme: z.object({ primary: hex, rose: hex, blush: hex, mint: hex, mintDark: hex, lilac: hex, gold: hex, background: hex }).partial().optional(),
  pages: z.object({
    about: z.string().max(6000), exchanges: z.string().max(6000), shipping: z.string().max(6000),
    privacy: z.string().max(6000), contact: z.string().max(2000),
  }).partial().optional(),
  shipping: z.object({
    mode: z.enum(['combinar', 'tabela']),
    provider: z.enum(['manual', 'melhorenvio', 'correios']),
    table: z.object({ local: money, estado: money, nordeste: money, outras: money }),
    freeAbove: z.number().int().min(0),
    pickupNote: z.string().max(300),
  }).partial().optional(),
  payments: z.object({
    pix: z.boolean(), cartao: z.boolean(), combinar: z.boolean(),
    provider: z.enum(['manual', 'mercadopago']), note: z.string().max(300),
  }).partial().optional(),
  inventory: z.object({ lowStockThreshold: z.number().int().min(0).max(100) }).partial().optional(),
  privacy: z.object({ retentionMonths: z.number().int().min(6).max(120) }).partial().optional(),
  integrations: z.object({ cepLookup: z.boolean() }).partial().optional(),
});
