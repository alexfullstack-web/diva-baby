import { z } from 'zod';

const digits = (s) => String(s ?? '').replace(/\D/g, '');

export const phoneSchema = z
  .string()
  .transform(digits)
  .refine((d) => d.length === 10 || d.length === 11, 'Telefone com DDD inválido');

export const cepSchema = z
  .string()
  .transform(digits)
  .refine((d) => d.length === 8, 'CEP inválido');

const text = (min, max, msg) => z.string().trim().min(min, msg).max(max);

export const orderSchema = z
  .object({
    customer: z.object({
      name: text(3, 80, 'Informe seu nome completo'),
      phone: phoneSchema,
      email: z.union([z.literal(''), z.string().trim().email('E-mail inválido')]).optional(),
    }),
    delivery: z.object({
      method: z.enum(['retirada', 'envio']),
      address: z
        .object({
          cep: cepSchema,
          street: text(3, 120, 'Informe a rua'),
          number: text(1, 20, 'Informe o número'),
          complement: z.string().trim().max(80).optional().default(''),
          district: text(2, 80, 'Informe o bairro'),
          city: text(2, 80, 'Informe a cidade'),
          state: z.string().trim().length(2, 'UF com 2 letras').transform((s) => s.toUpperCase()),
        })
        .optional(),
    }),
    payment: z.enum(['pix', 'cartao', 'combinar']),
    items: z
      .array(
        z.object({
          productId: z.number().int().positive(),
          size: text(1, 10),
          color: text(1, 40),
          qty: z.number().int().min(1).max(20),
        })
      )
      .min(1, 'Seu carrinho está vazio')
      .max(50),
    notes: z.string().trim().max(500).optional().default(''),
    consent: z.literal(true, { message: 'É preciso aceitar a política de privacidade' }),
  })
  .refine((o) => o.delivery.method !== 'envio' || !!o.delivery.address, {
    message: 'Informe o endereço de entrega',
    path: ['delivery', 'address'],
  });

const colorSchema = z.object({
  name: text(1, 40, 'Nome da cor obrigatório'),
  hex: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor em formato #RRGGBB'),
});

export const productSchema = z
  .object({
    name: text(2, 100, 'Nome muito curto'),
    description: z.string().trim().max(2000).default(''),
    categoryId: z.number().int().positive(),
    gender: z.enum(['menina', 'menino', 'unissex']),
    priceCents: z.number().int().min(0).max(10_000_00),
    promoPriceCents: z.number().int().min(0).max(10_000_00).nullable().optional(),
    images: z.array(z.string().trim().max(2000)).max(8).default([]),
    colors: z.array(colorSchema).min(1, 'Cadastre pelo menos uma cor').max(12),
    sizes: z.array(text(1, 10)).min(1, 'Cadastre pelo menos um tamanho').max(20),
    isActive: z.boolean().default(true),
    isNew: z.boolean().default(false),
    stock: z
      .array(z.object({ size: z.string(), color: z.string(), qty: z.number().int().min(0).max(9999) }))
      .default([]),
  })
  .refine((p) => p.promoPriceCents == null || p.promoPriceCents < p.priceCents, {
    message: 'O preço promocional deve ser menor que o preço normal',
    path: ['promoPriceCents'],
  });

export function validate(schema, data) {
  const r = schema.safeParse(data);
  if (r.success) return { data: r.data };
  const issues = r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  return { error: issues[0]?.message || 'Dados inválidos', issues };
}
