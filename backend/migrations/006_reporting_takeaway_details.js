// Detaljer om takeaway i rapporteringen (fase 2 T071; FR-021, FR-026, FR-028, SC-006).
// - reporting.v_sales får tre nye kolonner sidst: ordered_at_local, pickup_at_local og status
//   (+ status_label på dansk), så "Ikke afhentet" kan skelnes fra "Udleveret" i Tableau.
//   Frokost fra appen har status 'paid' (Betalt); historiske data har 'Ukendt'.
// - reporting.v_takeaway_lines har én række pr. ret i betalte takeaway-bestillinger.
import { V_SALES as V_SALES_005 } from './005_reporting_takeaway.js';

const STATUS_LABEL = (col) => `CASE ${col}
           WHEN 'paid' THEN 'Betalt'
           WHEN 'ready' THEN 'Klar til afhentning'
           WHEN 'handed_out' THEN 'Udleveret'
           WHEN 'not_collected' THEN 'Ikke afhentet'
           ELSE 'Ukendt' END`;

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
              THEN COALESCE((SELECT sum(l.quantity) FROM takeaway_order_lines l WHERE l.order_id = t.id), 0)::integer
              ELSE 1 END AS quantity,
         p.amount_ore,
         round(p.amount_ore / 100.0, 2) AS amount_dkk,
         date_trunc('month', p.confirmed_at AT TIME ZONE 'Europe/Copenhagen')::date AS period_month,
         (p.confirmed_at AT TIME ZONE 'Europe/Copenhagen')::date AS sales_date,
         (p.confirmed_at AT TIME ZONE 'Europe/Copenhagen') AS occurred_at_local,
         CASE WHEN p.purpose = 'takeaway' THEN h.code END AS pickup_hub,
         (COALESCE(t.created_at, p.created_at) AT TIME ZONE 'Europe/Copenhagen') AS ordered_at_local,
         (t.pickup_at AT TIME ZONE 'Europe/Copenhagen') AS pickup_at_local,
         COALESCE(t.status, 'paid') AS status,
         ${STATUS_LABEL("COALESCE(t.status, 'paid')")} AS status_label
  FROM payments p
  JOIN outlets o ON o.id = p.outlet_id
  JOIN hubs h ON h.id = o.hub_id
  LEFT JOIN takeaway_orders t ON t.payment_id = p.id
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

const V_TAKEAWAY_LINES = `
  CREATE VIEW reporting.v_takeaway_lines AS
  SELECT 'App'::text AS source,
         CASE WHEN p.is_test THEN 'Ja' ELSE 'Nej' END AS test_payment,
         t.id AS order_id,
         'T-' || lpad(t.daily_number::text, 3, '0') AS order_number,
         h.code AS hub,
         o.name AS outlet,
         t.guest_type,
         p.method AS payment_method,
         pr.name AS product,
         l.quantity,
         l.unit_price_ore,
         l.line_total_ore,
         round(l.line_total_ore / 100.0, 2) AS line_total_dkk,
         t.status,
         ${STATUS_LABEL('t.status')} AS status_label,
         (t.created_at AT TIME ZONE 'Europe/Copenhagen') AS ordered_at_local,
         (t.pickup_at AT TIME ZONE 'Europe/Copenhagen') AS pickup_at_local,
         t.pickup_date
  FROM takeaway_orders t
  JOIN takeaway_order_lines l ON l.order_id = t.id
  JOIN products pr ON pr.id = l.product_id
  JOIN payments p ON p.id = t.payment_id
  JOIN outlets o ON o.id = t.outlet_id
  JOIN hubs h ON h.id = o.hub_id
  WHERE t.status IN ('paid', 'ready', 'handed_out', 'not_collected') AND p.status = 'confirmed'`;

export const up = (pgm) => {
  pgm.sql(`
    ${V_SALES};
    ${V_TAKEAWAY_LINES};
    GRANT SELECT ON ALL TABLES IN SCHEMA reporting TO tableau_reader;
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP VIEW reporting.v_takeaway_lines;
    DROP VIEW reporting.v_sales;
    ${V_SALES_005};
    GRANT SELECT ON ALL TABLES IN SCHEMA reporting TO tableau_reader;
  `);
};
