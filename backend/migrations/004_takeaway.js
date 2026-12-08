// Takeaway (fase 2 T030): produkttype takeaway, salgssteder pr. ret, afhentningsopsætning,
// bestillinger og linjer. Se .specify/data-model.md.
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE products DROP CONSTRAINT products_kind_check;
    ALTER TABLE products ADD CONSTRAINT products_kind_check CHECK (kind IN ('lunch', 'takeaway'));
    ALTER TABLE payments DROP CONSTRAINT payments_purpose_check;
    ALTER TABLE payments ADD CONSTRAINT payments_purpose_check CHECK (purpose IN ('lunch', 'takeaway'));

    CREATE TABLE product_outlets (
      product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      outlet_id uuid NOT NULL REFERENCES outlets(id),
      PRIMARY KEY (product_id, outlet_id)
    );

    CREATE TABLE takeaway_settings (
      outlet_id uuid PRIMARY KEY REFERENCES outlets(id),
      weekdays smallint[] NOT NULL DEFAULT '{1,2,3,4,5}' CHECK (weekdays <@ '{1,2,3,4,5,6,7}'::smallint[] AND cardinality(weekdays) > 0),
      window_start time NOT NULL,
      window_end time NOT NULL,
      slot_minutes smallint NOT NULL DEFAULT 15 CHECK (slot_minutes BETWEEN 5 AND 60),
      order_cutoff time NOT NULL DEFAULT '14:00',
      horizon_days smallint NOT NULL DEFAULT 5 CHECK (horizon_days BETWEEN 0 AND 14),
      CHECK (window_start < window_end)
    );

    CREATE TABLE takeaway_orders (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users(id),
      outlet_id uuid NOT NULL REFERENCES takeaway_settings(outlet_id),
      pickup_at timestamptz NOT NULL,
      pickup_date date NOT NULL,
      daily_number smallint NOT NULL CHECK (daily_number > 0),
      guest_type text NOT NULL CHECK (guest_type IN ('internal', 'external')),
      total_ore integer NOT NULL CHECK (total_ore > 0),
      status text NOT NULL DEFAULT 'pending_payment'
        CHECK (status IN ('pending_payment', 'paid', 'ready', 'handed_out', 'not_collected', 'failed')),
      payment_id uuid NOT NULL UNIQUE REFERENCES payments(id),
      source text NOT NULL DEFAULT 'app' CHECK (source = 'app'),
      is_test boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      paid_at timestamptz,
      ready_at timestamptz,
      handed_out_at timestamptz,
      closed_at timestamptz,
      UNIQUE (outlet_id, pickup_date, daily_number)
    );
    CREATE INDEX takeaway_orders_outlet_date_idx ON takeaway_orders (outlet_id, pickup_date, pickup_at);
    CREATE INDEX takeaway_orders_user_idx ON takeaway_orders (user_id, created_at DESC);

    CREATE TABLE takeaway_order_lines (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id uuid NOT NULL REFERENCES takeaway_orders(id) ON DELETE CASCADE,
      product_id uuid NOT NULL REFERENCES products(id),
      quantity smallint NOT NULL CHECK (quantity BETWEEN 1 AND 20),
      unit_price_ore integer NOT NULL CHECK (unit_price_ore > 0),
      line_total_ore integer NOT NULL CHECK (line_total_ore = quantity * unit_price_ore),
      UNIQUE (order_id, product_id)
    );
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE takeaway_order_lines, takeaway_orders, takeaway_settings, product_outlets;
    ALTER TABLE payments DROP CONSTRAINT payments_purpose_check;
    ALTER TABLE payments ADD CONSTRAINT payments_purpose_check CHECK (purpose IN ('lunch'));
    ALTER TABLE products DROP CONSTRAINT products_kind_check;
    ALTER TABLE products ADD CONSTRAINT products_kind_check CHECK (kind IN ('lunch'));
  `);
};
