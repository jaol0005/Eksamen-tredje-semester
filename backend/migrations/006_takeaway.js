// Takeaway (fase 2; data-model.md; FR-005, FR-006, FR-013, FR-014, FR-022–FR-026, FR-028, C9).
// Fase 1's tabeller får kun nye værdier og én ny kolonne. Status for en bestilling står kun ét
// sted: betalingens status i payments og udleveringen i takeaway_orders.fulfilment_status
// (research R6). Alle FK'er er ON DELETE RESTRICT.

export const up = (pgm) => {
  pgm.sql(`
    -- Ændringer i fase 1's tabeller
    ALTER TABLE products DROP CONSTRAINT products_kind_check;
    ALTER TABLE products ADD CONSTRAINT products_kind_check CHECK (kind IN ('lunch', 'takeaway'));

    ALTER TABLE payments DROP CONSTRAINT payments_purpose_check;
    ALTER TABLE payments ADD CONSTRAINT payments_purpose_check CHECK (purpose IN ('lunch', 'takeaway'));

    ALTER TABLE pos_items DROP CONSTRAINT pos_items_sales_type_check;
    ALTER TABLE pos_items ADD CONSTRAINT pos_items_sales_type_check
      CHECK (sales_type IN ('lunch', 'other', 'takeaway'));
    ALTER TABLE pos_items ADD COLUMN pickup_hub_id uuid NULL REFERENCES hubs (id) ON DELETE RESTRICT;

    -- Afhentningsopsætning pr. salgssted (dansk klokkeslæt, research R5)
    CREATE TABLE takeaway_pickup_settings (
      sales_point_id uuid PRIMARY KEY REFERENCES sales_points (id) ON DELETE RESTRICT,
      enabled        boolean NOT NULL DEFAULT false,
      window_start   time NOT NULL,
      window_end     time NOT NULL,
      slot_minutes   smallint NOT NULL DEFAULT 15,
      order_cutoff   time NOT NULL DEFAULT '14:00',
      horizon_days   smallint NOT NULL DEFAULT 5,
      updated_at     timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT takeaway_pickup_settings_window_check CHECK (window_start < window_end),
      CONSTRAINT takeaway_pickup_settings_slot_check CHECK (slot_minutes IN (5, 10, 15, 20, 30, 60)),
      CONSTRAINT takeaway_pickup_settings_cutoff_check CHECK (order_cutoff <= window_start),
      CONSTRAINT takeaway_pickup_settings_horizon_check CHECK (horizon_days BETWEEN 1 AND 14)
    );

    CREATE TABLE takeaway_pickup_weekdays (
      sales_point_id uuid NOT NULL REFERENCES takeaway_pickup_settings (sales_point_id) ON DELETE RESTRICT,
      iso_weekday    smallint NOT NULL,
      PRIMARY KEY (sales_point_id, iso_weekday),
      CONSTRAINT takeaway_pickup_weekdays_check CHECK (iso_weekday BETWEEN 1 AND 7)
    );

    CREATE TABLE takeaway_closed_dates (
      sales_point_id uuid NOT NULL REFERENCES takeaway_pickup_settings (sales_point_id) ON DELETE RESTRICT,
      closed_date    date NOT NULL,
      note           text NULL,
      PRIMARY KEY (sales_point_id, closed_date)
    );

    CREATE TABLE takeaway_offerings (
      sales_point_id uuid NOT NULL REFERENCES sales_points (id) ON DELETE RESTRICT,
      product_id     uuid NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
      PRIMARY KEY (sales_point_id, product_id)
    );

    CREATE FUNCTION takeaway_require_takeaway_product() RETURNS trigger AS $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM products WHERE id = NEW.product_id AND kind = 'takeaway') THEN
        RAISE EXCEPTION 'Produktet % er ikke en takeaway-ret', NEW.product_id
          USING ERRCODE = 'check_violation', CONSTRAINT = 'takeaway_offerings_kind_check';
      END IF;
      RETURN NEW;
    END $$ LANGUAGE plpgsql;

    CREATE TRIGGER takeaway_offerings_kind
      BEFORE INSERT OR UPDATE ON takeaway_offerings
      FOR EACH ROW EXECUTE FUNCTION takeaway_require_takeaway_product();

    CREATE TABLE takeaway_sold_out (
      sales_point_id uuid NOT NULL REFERENCES sales_points (id) ON DELETE RESTRICT,
      product_id     uuid NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
      sold_out_date  date NOT NULL,
      marked_by      uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
      marked_at      timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (sales_point_id, product_id, sold_out_date)
    );

    -- Bestillinger
    CREATE TABLE takeaway_orders (
      id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      payment_id        uuid NOT NULL UNIQUE REFERENCES payments (id) ON DELETE RESTRICT,
      sales_point_id    uuid NOT NULL REFERENCES sales_points (id) ON DELETE RESTRICT,
      pickup_at         timestamptz NOT NULL,
      pickup_date       date GENERATED ALWAYS AS ((pickup_at AT TIME ZONE 'Europe/Copenhagen')::date) STORED,
      order_number      smallint NULL,
      fulfilment_status text NULL,
      created_at        timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT takeaway_orders_order_number_check CHECK (order_number BETWEEN 1 AND 999),
      CONSTRAINT takeaway_orders_fulfilment_status_check
        CHECK (fulfilment_status IN ('paid', 'ready', 'collected', 'not_collected')),
      CONSTRAINT takeaway_orders_number_status_check
        CHECK ((order_number IS NULL) = (fulfilment_status IS NULL)),
      CONSTRAINT takeaway_orders_sales_point_date_number_key
        UNIQUE (sales_point_id, pickup_date, order_number)
    );
    CREATE INDEX takeaway_orders_kitchen_idx
      ON takeaway_orders (sales_point_id, pickup_date, pickup_at) WHERE fulfilment_status IS NOT NULL;
    CREATE INDEX takeaway_orders_open_idx
      ON takeaway_orders (pickup_date) WHERE fulfilment_status IN ('paid', 'ready');

    -- Bestillingens salgssted skal være betalingens salgssted.
    CREATE FUNCTION takeaway_orders_same_sales_point() RETURNS trigger AS $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM payments
                      WHERE id = NEW.payment_id AND sales_point_id = NEW.sales_point_id
                        AND purpose = 'takeaway') THEN
        RAISE EXCEPTION 'Bestillingens salgssted eller formål passer ikke med betalingen %', NEW.payment_id
          USING ERRCODE = 'check_violation', CONSTRAINT = 'takeaway_orders_payment_check';
      END IF;
      RETURN NEW;
    END $$ LANGUAGE plpgsql;

    CREATE TRIGGER takeaway_orders_same_sales_point
      BEFORE INSERT OR UPDATE OF payment_id, sales_point_id ON takeaway_orders
      FOR EACH ROW EXECUTE FUNCTION takeaway_orders_same_sales_point();

    -- En betalt bestilling kræver en bekræftelse fra gatewayen (C2). Tjekkes ved commit.
    CREATE FUNCTION takeaway_orders_require_confirmation() RETURNS trigger AS $$
    BEGIN
      IF NEW.fulfilment_status IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM payment_confirmations WHERE payment_id = NEW.payment_id) THEN
        RAISE EXCEPTION 'Bestilling % har en status uden en bekræftet betaling', NEW.id
          USING ERRCODE = 'check_violation', CONSTRAINT = 'takeaway_orders_confirmation_check';
      END IF;
      RETURN NULL;
    END $$ LANGUAGE plpgsql;

    CREATE CONSTRAINT TRIGGER takeaway_orders_require_confirmation
      AFTER INSERT OR UPDATE ON takeaway_orders
      DEFERRABLE INITIALLY DEFERRED
      FOR EACH ROW EXECUTE FUNCTION takeaway_orders_require_confirmation();

    CREATE TABLE takeaway_order_lines (
      id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id       uuid NOT NULL REFERENCES takeaway_orders (id) ON DELETE RESTRICT,
      product_id     uuid NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
      quantity       smallint NOT NULL,
      unit_price_ore integer NOT NULL,
      CONSTRAINT takeaway_order_lines_quantity_check CHECK (quantity BETWEEN 1 AND 20),
      CONSTRAINT takeaway_order_lines_unit_price_check CHECK (unit_price_ore > 0),
      CONSTRAINT takeaway_order_lines_order_product_key UNIQUE (order_id, product_id)
    );

    -- Linjernes sum skal være betalingens beløb, og hele bestillingen højst 20 stk. (ved commit).
    CREATE FUNCTION takeaway_order_lines_check_total() RETURNS trigger AS $$
    DECLARE
      v_order uuid := COALESCE(NEW.order_id, OLD.order_id);
      v_sum bigint;
      v_qty bigint;
      v_amount integer;
    BEGIN
      SELECT COALESCE(sum(quantity * unit_price_ore), 0), COALESCE(sum(quantity), 0)
        INTO v_sum, v_qty FROM takeaway_order_lines WHERE order_id = v_order;
      SELECT p.amount_ore INTO v_amount
        FROM takeaway_orders o JOIN payments p ON p.id = o.payment_id WHERE o.id = v_order;
      IF v_qty > 20 THEN
        RAISE EXCEPTION 'Bestilling % har % stk.; højst 20 er tilladt', v_order, v_qty
          USING ERRCODE = 'check_violation', CONSTRAINT = 'takeaway_order_lines_total_quantity_check';
      END IF;
      IF v_sum <> v_amount THEN
        RAISE EXCEPTION 'Linjerne i bestilling % summerer til % øre, men betalingen er % øre', v_order, v_sum, v_amount
          USING ERRCODE = 'check_violation', CONSTRAINT = 'takeaway_order_lines_amount_check';
      END IF;
      RETURN NULL;
    END $$ LANGUAGE plpgsql;

    CREATE CONSTRAINT TRIGGER takeaway_order_lines_check_total
      AFTER INSERT OR UPDATE OR DELETE ON takeaway_order_lines
      DEFERRABLE INITIALLY DEFERRED
      FOR EACH ROW EXECUTE FUNCTION takeaway_order_lines_check_total();

    CREATE TABLE takeaway_status_changes (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id      uuid NOT NULL REFERENCES takeaway_orders (id) ON DELETE RESTRICT,
      from_status   text NULL,
      to_status     text NOT NULL,
      actor         text NOT NULL,
      actor_user_id uuid NULL REFERENCES users (id) ON DELETE RESTRICT,
      changed_at    timestamptz NOT NULL DEFAULT now(),
      undone_at     timestamptz NULL,
      CONSTRAINT takeaway_status_changes_from_check
        CHECK (from_status IS NULL OR from_status IN ('paid', 'ready', 'collected', 'not_collected')),
      CONSTRAINT takeaway_status_changes_to_check
        CHECK (to_status IN ('paid', 'ready', 'collected', 'not_collected')),
      CONSTRAINT takeaway_status_changes_actor_check CHECK (actor IN ('staff', 'system')),
      CONSTRAINT takeaway_status_changes_actor_user_check
        CHECK ((actor = 'staff') = (actor_user_id IS NOT NULL))
    );
    CREATE INDEX takeaway_status_changes_order_idx ON takeaway_status_changes (order_id, changed_at DESC);

    CREATE TABLE takeaway_order_counters (
      sales_point_id uuid NOT NULL REFERENCES sales_points (id) ON DELETE RESTRICT,
      pickup_date    date NOT NULL,
      last_number    smallint NOT NULL,
      PRIMARY KEY (sales_point_id, pickup_date)
    );
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE takeaway_order_counters;
    DROP TABLE takeaway_status_changes;
    DROP TABLE takeaway_order_lines;
    DROP FUNCTION takeaway_order_lines_check_total();
    DROP TABLE takeaway_orders;
    DROP FUNCTION takeaway_orders_require_confirmation();
    DROP FUNCTION takeaway_orders_same_sales_point();
    DROP TABLE takeaway_sold_out;
    DROP TABLE takeaway_offerings;
    DROP FUNCTION takeaway_require_takeaway_product();
    DROP TABLE takeaway_closed_dates;
    DROP TABLE takeaway_pickup_weekdays;
    DROP TABLE takeaway_pickup_settings;
    ALTER TABLE pos_items DROP COLUMN pickup_hub_id;
    ALTER TABLE pos_items DROP CONSTRAINT pos_items_sales_type_check;
    ALTER TABLE pos_items ADD CONSTRAINT pos_items_sales_type_check CHECK (sales_type IN ('lunch', 'other'));
    ALTER TABLE payments DROP CONSTRAINT payments_purpose_check;
    ALTER TABLE payments ADD CONSTRAINT payments_purpose_check CHECK (purpose IN ('lunch'));
    ALTER TABLE products DROP CONSTRAINT products_kind_check;
    ALTER TABLE products ADD CONSTRAINT products_kind_check CHECK (kind IN ('lunch'));
  `);
};
