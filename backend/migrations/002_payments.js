// Betalinger, bekræftelser og den simulerede gateways tilstand (data-model-fase1.md;
// FR-008, FR-013, FR-017, FR-029, C2, C9).

export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE payments (
      id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id            uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
      sales_point_id     uuid NOT NULL REFERENCES sales_points (id) ON DELETE RESTRICT,
      purpose            text NOT NULL,
      guest_type         text NOT NULL,
      method             text NOT NULL,
      channel            text NOT NULL,
      amount_ore         integer NOT NULL,
      status             text NOT NULL DEFAULT 'pending',
      status_reason      text NULL,
      gateway_payment_id text NULL,
      idempotency_key    uuid NOT NULL,
      source             text NOT NULL DEFAULT 'app',
      is_test            boolean NOT NULL DEFAULT true,
      created_at         timestamptz NOT NULL DEFAULT now(),
      settled_at         timestamptz NULL,
      CONSTRAINT payments_purpose_check CHECK (purpose IN ('lunch')),
      CONSTRAINT payments_guest_type_check CHECK (guest_type IN ('internal', 'external')),
      CONSTRAINT payments_method_check CHECK (method IN ('card', 'mobilepay', 'apple_pay')),
      CONSTRAINT payments_channel_check CHECK (channel IN ('nets_test', 'simulated')),
      CONSTRAINT payments_amount_ore_check CHECK (amount_ore > 0),
      CONSTRAINT payments_status_check
        CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'expired')),
      CONSTRAINT payments_source_check CHECK (source = 'app'),
      CONSTRAINT payments_is_test_check CHECK (is_test),
      -- Apple Pay er altid simuleret (R2).
      CONSTRAINT payments_method_channel_check
        CHECK (channel = 'simulated' OR method = 'card' OR method = 'mobilepay'),
      CONSTRAINT payments_user_idempotency_key UNIQUE (user_id, idempotency_key),
      CONSTRAINT payments_channel_gateway_payment_id_key UNIQUE (channel, gateway_payment_id)
    );

    CREATE INDEX payments_pending_created_at_idx ON payments (created_at) WHERE status = 'pending';
    CREATE INDEX payments_user_created_at_idx ON payments (user_id, created_at DESC);

    -- Højst én bekræftelse pr. betaling (FR-013): payment_id er primærnøglen.
    CREATE TABLE payment_confirmations (
      payment_id          uuid PRIMARY KEY REFERENCES payments (id) ON DELETE RESTRICT,
      gateway_payment_id  text NOT NULL,
      verified_amount_ore integer NOT NULL,
      verified_via        text NOT NULL,
      confirmed_at        timestamptz NOT NULL,
      CONSTRAINT payment_confirmations_amount_check CHECK (verified_amount_ore > 0),
      CONSTRAINT payment_confirmations_verified_via_check
        CHECK (verified_via IN ('return', 'webhook', 'status_poll', 'reconcile_job'))
    );

    -- Det verificerede beløb skal være betalingens låste beløb.
    CREATE FUNCTION check_confirmation_amount() RETURNS trigger
    LANGUAGE plpgsql AS $$
    DECLARE
      expected integer;
    BEGIN
      SELECT amount_ore INTO expected FROM payments WHERE id = NEW.payment_id;
      IF expected IS DISTINCT FROM NEW.verified_amount_ore THEN
        RAISE EXCEPTION 'verified_amount_ore % matcher ikke payments.amount_ore % for betaling %',
          NEW.verified_amount_ore, expected, NEW.payment_id
          USING ERRCODE = 'check_violation';
      END IF;
      RETURN NEW;
    END;
    $$;

    CREATE TRIGGER payment_confirmations_amount_trigger
      BEFORE INSERT OR UPDATE ON payment_confirmations
      FOR EACH ROW EXECUTE FUNCTION check_confirmation_amount();

    CREATE TABLE simulated_gateway_payments (
      id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      payment_id uuid NOT NULL UNIQUE REFERENCES payments (id) ON DELETE RESTRICT,
      method     text NOT NULL,
      amount_ore integer NOT NULL,
      status     text NOT NULL DEFAULT 'created',
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT simulated_gateway_payments_method_check CHECK (method IN ('mobilepay', 'apple_pay')),
      CONSTRAINT simulated_gateway_payments_amount_check CHECK (amount_ore > 0),
      CONSTRAINT simulated_gateway_payments_status_check
        CHECK (status IN ('created', 'authorized', 'charged', 'declined', 'cancelled'))
    );
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE simulated_gateway_payments;
    DROP TRIGGER payment_confirmations_amount_trigger ON payment_confirmations;
    DROP FUNCTION check_confirmation_amount();
    DROP TABLE payment_confirmations;
    DROP TABLE payments;
  `);
};
