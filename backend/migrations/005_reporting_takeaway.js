// Takeaway i rapporteringen (fase 2 T062; FR-026, FR-028, FR-029).
// - historical_sales/historical_daily_sales får 'takeaway' som salgstype og afhentnings-HUB (udledt af varetitlen).
// - reporting.v_sales genskabes: appens takeaway tæller antal retter (sum af linjer), og en ny kolonne
//   pickup_hub viser, hvor maden hentes. Kolonnen tilføjes sidst, så eksisterende Tableau-felter består.

import { createReporting } from './003_import_reporting.js';

export const V_SALES = `
  CREATE OR REPLACE VIEW reporting.v_sales AS
  SELECT 'App'::text AS source,
         p.is_test,
         CASE WHEN p.is_test THEN 'Ja' ELSE 'Nej' END AS test_payment,
         p.purpose AS sales_type,
         h.code AS hub,
         o.name AS outlet,
         p.guest_type,
         p.method AS payment_method,
         CASE WHEN p.purpose = 'takeaway'
              THEN COALESCE((SELECT sum(l.quantity) FROM takeaway_orders t JOIN takeaway_order_lines l ON l.order_id = t.id
                             WHERE t.payment_id = p.id), 0)::integer
              ELSE 1 END AS quantity,
         p.amount_ore,
         round(p.amount_ore / 100.0, 2) AS amount_dkk,
         date_trunc('month', p.confirmed_at AT TIME ZONE 'Europe/Copenhagen')::date AS period_month,
         (p.confirmed_at AT TIME ZONE 'Europe/Copenhagen')::date AS sales_date,
         (p.confirmed_at AT TIME ZONE 'Europe/Copenhagen') AS occurred_at_local,
         CASE WHEN p.purpose = 'takeaway' THEN h.code END AS pickup_hub
  FROM payments p
  JOIN outlets o ON o.id = p.outlet_id
  JOIN hubs h ON h.id = o.hub_id
  WHERE p.status = 'confirmed'
  UNION ALL
  SELECT 'Historisk import', false, 'Nej',
         s.sales_type, h.code, o.name,
         COALESCE(s.guest_type, 'Ukendt'),
         'Ukendt',
         s.quantity, s.amount_ore, round(s.amount_ore / 100.0, 2),
         s.period_month, NULL::date, NULL::timestamp,
         ph.code
  FROM historical_sales s
  JOIN outlets o ON o.id = s.outlet_id
  JOIN hubs h ON h.id = o.hub_id
  LEFT JOIN hubs ph ON ph.id = s.pickup_hub_id`;

export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE historical_sales DROP CONSTRAINT historical_sales_sales_type_check;
    ALTER TABLE historical_sales ADD CONSTRAINT historical_sales_sales_type_check CHECK (sales_type IN ('lunch', 'takeaway', 'other'));
    ALTER TABLE historical_sales ADD COLUMN pickup_hub_id uuid REFERENCES hubs(id);

    ALTER TABLE historical_daily_sales DROP CONSTRAINT historical_daily_sales_sales_type_check;
    ALTER TABLE historical_daily_sales ADD CONSTRAINT historical_daily_sales_sales_type_check CHECK (sales_type IN ('lunch', 'takeaway', 'other'));

    ${V_SALES};

    GRANT SELECT ON ALL TABLES IN SCHEMA reporting TO tableau_reader;
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP VIEW reporting.v_sales;
    DELETE FROM historical_sales WHERE sales_type = 'takeaway';
    DELETE FROM historical_daily_sales WHERE sales_type = 'takeaway';
    ALTER TABLE historical_sales DROP COLUMN pickup_hub_id;
    ALTER TABLE historical_sales DROP CONSTRAINT historical_sales_sales_type_check;
    ALTER TABLE historical_sales ADD CONSTRAINT historical_sales_sales_type_check CHECK (sales_type IN ('lunch', 'other'));
    ALTER TABLE historical_daily_sales DROP CONSTRAINT historical_daily_sales_sales_type_check;
    ALTER TABLE historical_daily_sales ADD CONSTRAINT historical_daily_sales_sales_type_check CHECK (sales_type IN ('lunch', 'other'));
  `);
  createReporting(pgm);
};
