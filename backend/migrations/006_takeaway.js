export async function up(pgm) {
  pgm.sql(`
    ALTER TABLE payments DROP CONSTRAINT payments_purpose_check;
    ALTER TABLE payments ALTER COLUMN outlet_id DROP NOT NULL;
    ALTER TABLE payments ADD CONSTRAINT payments_purpose_check CHECK (purpose IN ('lunch','takeaway'));
    ALTER TABLE payments ADD CONSTRAINT lunch_needs_outlet CHECK (purpose<>'lunch' OR outlet_id IS NOT NULL);
    CREATE TABLE takeaway_settings (
      hub_id uuid PRIMARY KEY REFERENCES hubs(id),
      dish text NOT NULL, description text NOT NULL,
      unit_price_ore integer NOT NULL CHECK (unit_price_ore > 0),
      pickup_start time NOT NULL DEFAULT '15:00', pickup_end time NOT NULL DEFAULT '17:00',
      slot_minutes integer NOT NULL DEFAULT 30 CHECK (slot_minutes BETWEEN 5 AND 120),
      cutoff_minutes integer NOT NULL DEFAULT 30 CHECK (cutoff_minutes BETWEEN 0 AND 1440),
      active boolean NOT NULL DEFAULT true,
      CHECK (pickup_start < pickup_end)
    );
    INSERT INTO takeaway_settings(hub_id,dish,description,unit_price_ore)
      SELECT id,CASE code WHEN 'HUB1' THEN 'Dagens grønne gryde' WHEN 'HUB2' THEN 'Dagens pastaret' ELSE 'Dagens varme ret' END,
        'Fiktiv demonstrationsret – den faktiske menu afklares med Madkastellet.',6500
      FROM hubs WHERE code IN ('HUB1','HUB2','HUB3') ON CONFLICT DO NOTHING;
    CREATE TABLE takeaway_orders (
      id uuid PRIMARY KEY, payment_id uuid NOT NULL UNIQUE REFERENCES payments(id),
      user_id uuid NOT NULL REFERENCES users(id), hub_id uuid NOT NULL REFERENCES hubs(id),
      order_number text NOT NULL UNIQUE, dish text NOT NULL, quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 20),
      unit_price_ore integer NOT NULL CHECK(unit_price_ore>0), amount_ore integer NOT NULL CHECK(amount_ore=quantity*unit_price_ore),
      pickup_at timestamptz NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','ready','collected','failed')),
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX takeaway_orders_hub_pickup_idx ON takeaway_orders(hub_id,pickup_at);
    CREATE VIEW reporting.v_takeaway_orders AS SELECT o.order_number,h.name AS hub,o.dish,o.quantity,o.unit_price_ore,o.amount_ore,
      o.pickup_at,o.status,p.status AS payment_status,p.confirmed_at,o.created_at
      FROM takeaway_orders o JOIN hubs h ON h.id=o.hub_id JOIN payments p ON p.id=o.payment_id;
    GRANT SELECT ON reporting.v_takeaway_orders TO tableau_reader;
  `);
}
export async function down() { throw new Error('Takeaway-ordrer må ikke slettes automatisk.'); }
