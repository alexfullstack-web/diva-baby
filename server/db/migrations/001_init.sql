-- 001_init — estrutura inicial da loja Diva Baby (PostgreSQL / Supabase)
-- Dinheiro em centavos (INTEGER). Datas em TIMESTAMPTZ.

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'equipe')),
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Recuperação de senha (preparada: o token é gerado; o envio por e-mail é ligado depois)
CREATE TABLE password_resets (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id          SERIAL PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  kind        TEXT NOT NULL DEFAULT 'roupa' CHECK (kind IN ('roupa', 'calcado', 'acessorio')),
  image_url   TEXT,
  color       TEXT NOT NULL DEFAULT '#FBE3E4',
  sort        INT NOT NULL DEFAULT 0
);

CREATE TABLE products (
  id                SERIAL PRIMARY KEY,
  slug              TEXT NOT NULL UNIQUE,
  name              TEXT NOT NULL,
  description       TEXT NOT NULL DEFAULT '',
  category_id       INT NOT NULL REFERENCES categories(id),
  gender            TEXT NOT NULL DEFAULT 'menina' CHECK (gender IN ('menina', 'menino', 'unissex')),
  price_cents       INT NOT NULL CHECK (price_cents > 0),
  promo_price_cents INT CHECK (promo_price_cents IS NULL OR promo_price_cents > 0),
  sizes             JSONB NOT NULL DEFAULT '[]',   -- ordem de exibição dos tamanhos
  colors            JSONB NOT NULL DEFAULT '[]',   -- [{ "name": "Rosa", "hex": "#EFA8AC" }]
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  is_featured       BOOLEAN NOT NULL DEFAULT FALSE, -- destaque / novidade
  is_bestseller     BOOLEAN NOT NULL DEFAULT FALSE, -- marcado manualmente como mais vendido
  is_sample         BOOLEAN NOT NULL DEFAULT FALSE, -- produto fictício de demonstração
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (promo_price_cents IS NULL OR promo_price_cents < price_cents)
);
CREATE INDEX idx_products_category ON products(category_id) WHERE is_active;
CREATE INDEX idx_products_created ON products(created_at DESC);

CREATE TABLE product_images (
  id          SERIAL PRIMARY KEY,
  product_id  INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  url         TEXT NOT NULL,
  thumb_url   TEXT,
  alt         TEXT NOT NULL DEFAULT '',
  color       TEXT,               -- se preenchida, a foto é mostrada quando essa cor é escolhida
  sort        INT NOT NULL DEFAULT 0
);
CREATE INDEX idx_product_images_product ON product_images(product_id, sort);

-- Cada combinação tamanho × cor é uma variação
CREATE TABLE product_variants (
  id          SERIAL PRIMARY KEY,
  product_id  INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  size        TEXT NOT NULL,
  color       TEXT NOT NULL,
  color_hex   TEXT NOT NULL DEFAULT '#EFA8AC',
  sku         TEXT NOT NULL UNIQUE,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (product_id, size, color)
);

CREATE TABLE inventory (
  variant_id  INT PRIMARY KEY REFERENCES product_variants(id) ON DELETE CASCADE,
  quantity    INT NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE customers (
  id              SERIAL PRIMARY KEY,
  name            TEXT NOT NULL,
  phone           TEXT NOT NULL UNIQUE,      -- só dígitos, com DDD
  address         JSONB,
  consent_at      TIMESTAMPTZ,               -- aceite da política de privacidade (LGPD)
  anonymized_at   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE orders (
  id               SERIAL PRIMARY KEY,
  number           INT NOT NULL UNIQUE,      -- exibido como #000001
  customer_id      INT REFERENCES customers(id) ON DELETE SET NULL,
  status           TEXT NOT NULL DEFAULT 'novo'
                   CHECK (status IN ('novo','confirmado','separando','enviado','entregue','cancelado')),
  delivery_method  TEXT NOT NULL CHECK (delivery_method IN ('retirada','envio')),
  shipping_cents   INT,                      -- NULL = a combinar
  shipping_label   TEXT,
  payment_method   TEXT NOT NULL CHECK (payment_method IN ('pix','cartao','combinar')),
  payment_status   TEXT NOT NULL DEFAULT 'pendente',
  payment_ref      TEXT,                     -- futuro: id da transação (Mercado Pago)
  subtotal_cents   INT NOT NULL,
  total_cents      INT NOT NULL,
  customer_snapshot JSONB NOT NULL,          -- nome, telefone e endereço no momento do pedido
  notes            TEXT,
  stock_deducted_at  TIMESTAMPTZ,            -- preenchido na baixa (uma única vez)
  stock_restored_at  TIMESTAMPTZ,            -- preenchido na devolução (uma única vez)
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE SEQUENCE order_number_seq START 1;
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_created ON orders(created_at DESC);
CREATE INDEX idx_orders_customer ON orders(customer_id);

CREATE TABLE order_items (
  id               SERIAL PRIMARY KEY,
  order_id         INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id       INT REFERENCES products(id) ON DELETE SET NULL,
  variant_id       INT REFERENCES product_variants(id) ON DELETE SET NULL,
  product_name     TEXT NOT NULL,
  size             TEXT NOT NULL,
  color            TEXT NOT NULL,
  quantity         INT NOT NULL CHECK (quantity > 0),
  unit_price_cents INT NOT NULL
);
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_order_items_product ON order_items(product_id);

CREATE TABLE order_status_history (
  id          SERIAL PRIMARY KEY,
  order_id    INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status      TEXT NOT NULL,
  note        TEXT,
  user_id     INT REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_status_history_order ON order_status_history(order_id);

-- Toda entrada e saída de estoque fica registrada
CREATE TABLE inventory_movements (
  id            SERIAL PRIMARY KEY,
  variant_id    INT REFERENCES product_variants(id) ON DELETE SET NULL,
  product_name  TEXT NOT NULL,
  size          TEXT NOT NULL,
  color         TEXT NOT NULL,
  delta         INT NOT NULL,              -- negativo = saída
  balance_after INT NOT NULL,
  reason        TEXT NOT NULL CHECK (reason IN ('venda','cancelamento','ajuste','entrada','cadastro')),
  order_id      INT REFERENCES orders(id) ON DELETE SET NULL,
  user_id       INT REFERENCES users(id) ON DELETE SET NULL,
  note          TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_movements_created ON inventory_movements(created_at DESC);
CREATE INDEX idx_movements_variant ON inventory_movements(variant_id);
-- Garante, no próprio banco, uma única baixa e uma única devolução por item de pedido
CREATE UNIQUE INDEX uq_movement_order_once ON inventory_movements(order_id, variant_id, reason)
  WHERE order_id IS NOT NULL AND reason IN ('venda','cancelamento');

CREATE TABLE store_settings (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE banners (
  id          SERIAL PRIMARY KEY,
  title       TEXT NOT NULL,
  subtitle    TEXT NOT NULL DEFAULT '',
  cta_label   TEXT NOT NULL DEFAULT '',
  cta_link    TEXT NOT NULL DEFAULT '/',
  image_url   TEXT,
  background  TEXT NOT NULL DEFAULT '#FBE3E4',
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  sort        INT NOT NULL DEFAULT 0
);

-- Registro de operações administrativas importantes
CREATE TABLE audit_logs (
  id          SERIAL PRIMARY KEY,
  user_id     INT REFERENCES users(id) ON DELETE SET NULL,
  user_name   TEXT,
  action      TEXT NOT NULL,
  entity      TEXT NOT NULL,
  entity_id   TEXT,
  details     JSONB,
  ip          TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_created ON audit_logs(created_at DESC);
