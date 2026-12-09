// Fælles kerne: steder, lejere, brugere, produkter og priser (data-model-fase1.md;
// FR-001–FR-005a, FR-026, C9). CHECK-reglerne er navngivet, så senere faser kan
// udvide de tilladte værdier i en ny migration.

export const up = (pgm) => {
  pgm.sql(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
    CREATE EXTENSION IF NOT EXISTS citext;
    CREATE EXTENSION IF NOT EXISTS btree_gist;

    CREATE TABLE hubs (
      id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      code       text NOT NULL UNIQUE,
      name       text NOT NULL,
      active     boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE sales_points (
      id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      hub_id     uuid NOT NULL REFERENCES hubs (id) ON DELETE RESTRICT,
      name       text NOT NULL,
      pos_name   text NOT NULL UNIQUE,
      active     boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT sales_points_hub_name_key UNIQUE (hub_id, name)
    );

    CREATE TABLE tenants (
      id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name       text NOT NULL UNIQUE,
      active     boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE tenant_email_domains (
      id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id uuid NOT NULL REFERENCES tenants (id) ON DELETE RESTRICT,
      domain    citext NOT NULL UNIQUE,
      CONSTRAINT tenant_email_domains_domain_check
        CHECK (domain::text = lower(domain::text) AND position('@' in domain::text) = 0)
    );

    CREATE TABLE users (
      id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email                   citext NOT NULL UNIQUE,
      password_hash           text NOT NULL,
      name                    text NOT NULL,
      role                    text NOT NULL DEFAULT 'guest',
      default_hub_id          uuid NULL REFERENCES hubs (id) ON DELETE RESTRICT,
      declared_guest_type     text NOT NULL DEFAULT 'external',
      confirmed_guest_type    text NOT NULL DEFAULT 'external',
      guest_type_confirmed_by text NULL,
      guest_type_confirmed_at timestamptz NULL,
      work_email              citext NULL,
      work_email_verified_at  timestamptz NULL,
      created_at              timestamptz NOT NULL DEFAULT now(),
      updated_at              timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT users_role_check CHECK (role IN ('guest', 'staff', 'admin')),
      CONSTRAINT users_declared_guest_type_check CHECK (declared_guest_type IN ('internal', 'external')),
      CONSTRAINT users_confirmed_guest_type_check CHECK (confirmed_guest_type IN ('internal', 'external')),
      CONSTRAINT users_guest_type_confirmed_by_check
        CHECK (guest_type_confirmed_by IS NULL OR guest_type_confirmed_by IN ('work_email', 'admin')),
      CONSTRAINT users_confirmed_internal_check
        CHECK ((confirmed_guest_type = 'internal') = (guest_type_confirmed_by IS NOT NULL)),
      CONSTRAINT users_work_email_verified_check
        CHECK (work_email_verified_at IS NULL OR work_email IS NOT NULL)
    );

    -- En arbejdsmail kan kun være verificeret på én konto ad gangen (FR-005a).
    CREATE UNIQUE INDEX users_verified_work_email_key
      ON users (work_email) WHERE work_email_verified_at IS NOT NULL;

    CREATE TABLE email_verifications (
      id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id    uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
      email      citext NOT NULL,
      token_hash text NOT NULL UNIQUE,
      expires_at timestamptz NOT NULL,
      used_at    timestamptz NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE products (
      id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      kind        text NOT NULL,
      name        text NOT NULL,
      description text NULL,
      active      boolean NOT NULL DEFAULT true,
      created_at  timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT products_kind_check CHECK (kind IN ('lunch'))
    );

    CREATE TABLE prices (
      id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      product_id uuid NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
      guest_type text NOT NULL,
      amount_ore integer NOT NULL,
      valid_from timestamptz NOT NULL,
      valid_to   timestamptz NULL,
      CONSTRAINT prices_guest_type_check CHECK (guest_type IN ('internal', 'external')),
      CONSTRAINT prices_amount_ore_check CHECK (amount_ore > 0),
      CONSTRAINT prices_period_check CHECK (valid_to IS NULL OR valid_to > valid_from),
      -- Ingen overlappende prisperioder for samme produkt og gæstetype.
      CONSTRAINT prices_no_overlap EXCLUDE USING gist (
        product_id WITH =,
        guest_type WITH =,
        tstzrange(valid_from, valid_to) WITH &&
      )
    );
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE prices;
    DROP TABLE products;
    DROP TABLE email_verifications;
    DROP TABLE users;
    DROP TABLE tenant_email_domains;
    DROP TABLE tenants;
    DROP TABLE sales_points;
    DROP TABLE hubs;
  `);
};
