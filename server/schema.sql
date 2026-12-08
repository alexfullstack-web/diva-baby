-- Esquema Postgres da loja Diva Baby (compatível com Supabase).
-- Valores em dinheiro são guardados em centavos (inteiros) para evitar erro de arredondamento.

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_users (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categories (
  id          SERIAL PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  sort        INT  NOT NULL DEFAULT 0,
  kind        TEXT NOT NULL DEFAULT 'roupa', -- roupa | calcado | acessorio
  emoji       TEXT,
  color       TEXT
);

CREATE TABLE IF NOT EXISTS products (
  id                SERIAL PRIMARY KEY,
  slug              TEXT NOT NULL UNIQUE,
  name              TEXT NOT NULL,
  description       TEXT NOT NULL DEFAULT '',
  category_id       INT  NOT NULL REFERENCES categories(id),
  gender            TEXT NOT NULL DEFAULT 'unissex', -- menina | menino | unissex
  price_cents       INT  NOT NULL CHECK (price_cents >= 0),
  promo_price_cents INT  CHECK (promo_price_cents IS NULL OR promo_price_cents >= 0),
  images            JSONB NOT NULL DEFAULT '[]',   -- lista de URLs
  colors            JSONB NOT NULL DEFAULT '[]',   -- [{ "name": "Rosa", "hex": "#f6b3c8" }]
  sizes             JSONB NOT NULL DEFAULT '[]',   -- ["1","2","4"]
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  is_new            BOOLEAN NOT NULL DEFAULT FALSE,
  is_sample         BOOLEAN NOT NULL DEFAULT FALSE, -- produto de exemplo (demonstração)
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Estoque por produto + tamanho + cor
CREATE TABLE IF NOT EXISTS stock (
  product_id INT  NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  size       TEXT NOT NULL,
  color      TEXT NOT NULL,
  qty        INT  NOT NULL DEFAULT 0 CHECK (qty >= 0),
  PRIMARY KEY (product_id, size, color)
);

CREATE TABLE IF NOT EXISTS customers (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  phone       TEXT NOT NULL UNIQUE, -- somente dígitos, com DDD
  email       TEXT,
  address     JSONB,
  consent_at  TIMESTAMPTZ,           -- aceite da política de privacidade (LGPD)
  anonymized  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id               SERIAL PRIMARY KEY,
  code             TEXT UNIQUE,
  customer_id      INT REFERENCES customers(id),
  status           TEXT NOT NULL DEFAULT 'novo', -- novo | confirmado | separando | enviado | entregue | cancelado
  delivery_method  TEXT NOT NULL,                -- retirada | envio
  shipping_cents   INT,                          -- NULL = frete a combinar
  shipping_label   TEXT,
  payment_method   TEXT NOT NULL,                -- pix | cartao | combinar
  payment_status   TEXT NOT NULL DEFAULT 'pendente',
  payment_ref      TEXT,                         -- id da transação (Mercado Pago etc.) no futuro
  subtotal_cents   INT NOT NULL,
  total_cents      INT NOT NULL,
  customer_snapshot JSONB NOT NULL,              -- nome/telefone/endereço no momento do pedido
  notes            TEXT,
  stock_deducted   BOOLEAN NOT NULL DEFAULT FALSE,
  history          JSONB NOT NULL DEFAULT '[]',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_items (
  id               SERIAL PRIMARY KEY,
  order_id         INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id       INT REFERENCES products(id),
  product_name     TEXT NOT NULL,
  size             TEXT NOT NULL,
  color            TEXT NOT NULL,
  qty              INT  NOT NULL CHECK (qty > 0),
  unit_price_cents INT  NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
