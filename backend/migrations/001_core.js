// Fælles kerne (fase 1 T009): brugere, lejere, HUB'er, salgssteder, produkter, priser og betalinger.
// Se .specify/data-model-fase1.md. Navne er engelske, beløb er heltal i øre, tid er timestamptz (UTC).

export const up = (pgm) => {
  pgm.sql(`
    CREATE EXTENSION IF NOT EXISTS citext;
    CREATE EXTENSION IF NOT EXISTS btree_gist;

    CREATE TABLE hubs (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      code text NOT NULL UNIQUE,
      name text NOT NULL,
      active boolean NOT NULL DEFAULT true
    );

    CREATE TABLE outlets (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      hub_id uuid NOT NULL REFERENCES hubs(id),
      name text NOT NULL,
      active boolean NOT NULL DEFAULT true,
      UNIQUE (hub_id, name)
    );

    CREATE TABLE users (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email citext NOT NULL UNIQUE,
      password_hash text NOT NULL,
      name text NOT NULL,
      role text NOT NULL DEFAULT 'guest' CHECK (role IN ('guest', 'staff', 'admin')),
      default_hub_id uuid REFERENCES hubs(id),
      declared_guest_type text NOT NULL DEFAULT 'external' CHECK (declared_guest_type IN ('internal', 'external')),
      confirmed_guest_type text NOT NULL DEFAULT 'external' CHECK (confirmed_guest_type IN ('internal', 'external')),
      guest_type_confirmed_by text CHECK (guest_type_confirmed_by IN ('email', 'admin')),
      guest_type_confirmed_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE lessees (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name text NOT NULL UNIQUE,
      active boolean NOT NULL DEFAULT true
    );

    CREATE TABLE lessee_domains (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      lessee_id uuid NOT NULL REFERENCES lessees(id) ON DELETE CASCADE,
      domain citext NOT NULL UNIQUE
    );

    CREATE TABLE email_verifications (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users(id),
      email citext NOT NULL,
      token_hash text NOT NULL UNIQUE,
      expires_at timestamptz NOT NULL,
      used_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE products (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      kind text NOT NULL CHECK (kind IN ('lunch')),
      name text NOT NULL,
      description text NOT NULL DEFAULT '',
      active boolean NOT NULL DEFAULT true
    );

    CREATE TABLE prices (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      product_id uuid NOT NULL REFERENCES products(id),
      guest_type text NOT NULL CHECK (guest_type IN ('internal', 'external')),
      amount_ore integer NOT NULL CHECK (amount_ore > 0),
      valid_from timestamptz NOT NULL DEFAULT now(),
      valid_to timestamptz,
      CHECK (valid_to IS NULL OR valid_to > valid_from),
      -- Ingen overlappende priser for samme produkt og gæstetype (FR-021)
      EXCLUDE USING gist (product_id WITH =, guest_type WITH =, tstzrange(valid_from, valid_to) WITH &&)
    );

    CREATE TABLE payments (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users(id),
      outlet_id uuid NOT NULL REFERENCES outlets(id),
      purpose text NOT NULL CHECK (purpose IN ('lunch')),
      guest_type text NOT NULL CHECK (guest_type IN ('internal', 'external')),
      method text NOT NULL CHECK (method IN ('card', 'apple_pay', 'mobilepay')),
      method_simulated boolean NOT NULL DEFAULT false,
      amount_ore integer NOT NULL CHECK (amount_ore > 0),
      status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'failed')),
      failure_reason text CHECK (failure_reason IN ('declined', 'cancelled', 'expired', 'amount_mismatch', 'rejected', 'gateway_error')),
      gateway text NOT NULL CHECK (gateway IN ('nets', 'fake')),
      gateway_payment_id text UNIQUE,
      checkout_url text,
      charge_id text,
      source text NOT NULL DEFAULT 'app' CHECK (source = 'app'),
      is_test boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      confirmed_at timestamptz,
      failed_at timestamptz,
      CHECK ((status = 'confirmed') = (confirmed_at IS NOT NULL)),
      CHECK ((status = 'failed') = (failure_reason IS NOT NULL))
    );
    CREATE INDEX payments_user_created_idx ON payments (user_id, created_at DESC);
    CREATE INDEX payments_pending_idx ON payments (created_at) WHERE status = 'pending';

    CREATE TABLE staff_outlets (
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      outlet_id uuid NOT NULL REFERENCES outlets(id),
      PRIMARY KEY (user_id, outlet_id)
    );
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE staff_outlets, payments, prices, products, email_verifications,
      lessee_domains, lessees, users, outlets, hubs;
  `);
};
