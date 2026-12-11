// Ændringer efter feedback fra Martine (Madkastellet) på PoC'en, 11/12-2026:
// - Ingen interne og eksterne brugere: alle med login er medarbejdere hos en lejer og betaler
//   medarbejderprisen. Gæstetypen på brugeren og mailbekræftelsen fjernes.
// - En medarbejder kan tage eksterne gæster med som tilkøb til sin frokost (gæstepris 60,95 kr.).
//   Antal og stykpris gemmes på købet, så beløbet kan deles op i rapporteringen.
// - Ugens menu hentes ind fra en menukilde (API) og gemmes pr. dag.
// prices.guest_type bevares: 'internal' = medarbejderpris, 'external' = gæstepris (tilkøb).
import { V_SALES as V_SALES_006 } from './006_reporting_takeaway_details.js';

const GUEST_PRICE_ORE = 6095;

const V_SALES = `
  CREATE OR REPLACE VIEW reporting.v_sales AS
  SELECT 'App'::text AS source,
         p.is_test,
         CASE WHEN p.is_test THEN 'Ja' ELSE 'Nej' END AS test_payment,
         p.purpose AS sales_type,
         h.code AS hub,
         o.name AS outlet,
         part.guest_type,
         p.method AS payment_method,
         part.quantity,
         part.amount_ore,
         round(part.amount_ore / 100.0, 2) AS amount_dkk,
         date_trunc('month', p.confirmed_at AT TIME ZONE 'Europe/Copenhagen')::date AS period_month,
         (p.confirmed_at AT TIME ZONE 'Europe/Copenhagen')::date AS sales_date,
         (p.confirmed_at AT TIME ZONE 'Europe/Copenhagen') AS occurred_at_local,
         CASE WHEN p.purpose = 'takeaway' THEN h.code END AS pickup_hub,
         (COALESCE(t.created_at, p.created_at) AT TIME ZONE 'Europe/Copenhagen') AS ordered_at_local,
         (t.pickup_at AT TIME ZONE 'Europe/Copenhagen') AS pickup_at_local,
         COALESCE(t.status, 'paid') AS status,
         CASE COALESCE(t.status, 'paid')
           WHEN 'paid' THEN 'Betalt'
           WHEN 'ready' THEN 'Klar til afhentning'
           WHEN 'handed_out' THEN 'Udleveret'
           WHEN 'not_collected' THEN 'Ikke afhentet'
           ELSE 'Ukendt' END AS status_label
  FROM payments p
  JOIN outlets o ON o.id = p.outlet_id
  JOIN hubs h ON h.id = o.hub_id
  LEFT JOIN takeaway_orders t ON t.payment_id = p.id
  LEFT JOIN lunch_purchases lp ON lp.payment_id = p.id
  -- Et frokostkøb med gæster bliver til to rækker: medarbejderens frokost og gæsternes frokoster.
  CROSS JOIN LATERAL (
    SELECT p.guest_type,
           CASE WHEN p.purpose = 'takeaway'
                THEN COALESCE((SELECT sum(l.quantity) FROM takeaway_order_lines l WHERE l.order_id = t.id), 0)::integer
                ELSE 1 END AS quantity,
           p.amount_ore - COALESCE(lp.guest_count * lp.guest_unit_price_ore, 0) AS amount_ore
    UNION ALL
    SELECT 'external', lp.guest_count, lp.guest_count * lp.guest_unit_price_ore
    WHERE lp.guest_count > 0
  ) part
  WHERE p.status = 'confirmed'
  UNION ALL
  SELECT 'Historisk import', false, 'Nej',
         s.sales_type, h.code, o.name,
         COALESCE(s.guest_type, 'Ukendt'),
         'Ukendt',
         s.quantity, s.amount_ore, round(s.amount_ore / 100.0, 2),
         s.period_month, NULL::date, NULL::timestamp,
         ph.code,
         NULL::timestamp, NULL::timestamp, 'Ukendt', 'Ukendt'
  FROM historical_sales s
  JOIN outlets o ON o.id = s.outlet_id
  JOIN hubs h ON h.id = o.hub_id
  LEFT JOIN hubs ph ON ph.id = s.pickup_hub_id`;

const V_DAILY_SALES = `
  CREATE OR REPLACE VIEW reporting.v_daily_sales AS
  SELECT 'App'::text AS source, h.code AS hub, o.name AS outlet, p.purpose AS sales_type,
         (p.confirmed_at AT TIME ZONE 'Europe/Copenhagen')::date AS sales_date,
         sum(1 + COALESCE(lp.guest_count, 0))::integer AS quantity
  FROM payments p JOIN outlets o ON o.id = p.outlet_id JOIN hubs h ON h.id = o.hub_id
  LEFT JOIN lunch_purchases lp ON lp.payment_id = p.id
  WHERE p.status = 'confirmed' AND p.purpose = 'lunch'
  GROUP BY h.code, o.name, p.purpose, (p.confirmed_at AT TIME ZONE 'Europe/Copenhagen')::date
  UNION ALL
  SELECT 'Historisk import', h.code, o.name, d.sales_type, d.sales_date, sum(d.quantity)::integer
  FROM historical_daily_sales d JOIN outlets o ON o.id = d.outlet_id JOIN hubs h ON h.id = o.hub_id
  WHERE d.sales_type = 'lunch'
  GROUP BY h.code, o.name, d.sales_type, d.sales_date`;

export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE lunch_purchases
      ADD COLUMN guest_count integer NOT NULL DEFAULT 0 CHECK (guest_count BETWEEN 0 AND 5),
      ADD COLUMN guest_unit_price_ore integer NOT NULL DEFAULT 0 CHECK (guest_unit_price_ore >= 0),
      ADD CHECK (guest_count = 0 OR guest_unit_price_ore > 0);

    ALTER TABLE users
      DROP COLUMN declared_guest_type,
      DROP COLUMN confirmed_guest_type,
      DROP COLUMN guest_type_confirmed_by,
      DROP COLUMN guest_type_confirmed_at;
    DROP TABLE email_verifications;

    -- Gæsteprisen for frokost bliver 60,95 kr. Den gamle pris afsluttes, så historikken bevares (FR-021).
    WITH lunch AS (SELECT id FROM products WHERE kind = 'lunch'),
    closed AS (
      UPDATE prices SET valid_to = now()
      WHERE product_id IN (SELECT id FROM lunch) AND guest_type = 'external' AND valid_to IS NULL
        AND amount_ore <> ${GUEST_PRICE_ORE} AND valid_from < now()
      RETURNING product_id
    )
    INSERT INTO prices (product_id, guest_type, amount_ore, valid_from)
    SELECT product_id, 'external', ${GUEST_PRICE_ORE}, now() FROM closed;

    CREATE TABLE menu_days (
      menu_date date PRIMARY KEY,
      title text NOT NULL,
      description text NOT NULL DEFAULT '',
      source text NOT NULL,
      fetched_at timestamptz NOT NULL DEFAULT now()
    );

    ${V_SALES};
    ${V_DAILY_SALES};
    GRANT SELECT ON ALL TABLES IN SCHEMA reporting TO tableau_reader;
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    ${V_SALES_006};
    ${V_DAILY_SALES.replace('sum(1 + COALESCE(lp.guest_count, 0))', 'count(*)').replace('LEFT JOIN lunch_purchases lp ON lp.payment_id = p.id', '')};
    ALTER TABLE lunch_purchases DROP COLUMN guest_count, DROP COLUMN guest_unit_price_ore;
    DROP TABLE menu_days;
    CREATE TABLE email_verifications (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users(id),
      email citext NOT NULL,
      token_hash text NOT NULL UNIQUE,
      expires_at timestamptz NOT NULL,
      used_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    ALTER TABLE users
      ADD COLUMN declared_guest_type text NOT NULL DEFAULT 'internal' CHECK (declared_guest_type IN ('internal', 'external')),
      ADD COLUMN confirmed_guest_type text NOT NULL DEFAULT 'internal' CHECK (confirmed_guest_type IN ('internal', 'external')),
      ADD COLUMN guest_type_confirmed_by text CHECK (guest_type_confirmed_by IN ('email', 'admin')),
      ADD COLUMN guest_type_confirmed_at timestamptz;
  `);
};
