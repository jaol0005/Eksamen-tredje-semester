// Takeaway i reporting (fase 2 T064; data-model.md "Reporting"; FR-028, FR-030, C5, C6, R10).
// v_sales får samme kolonner i samme rækkefølge og to nye til sidst (pickup_hub og
// fulfilment_status), så dashboardets visning a–d virker uændret. Frokostgrenen beholder filteret
// purpose = 'lunch' (K3). Nyt view v_takeaway_orders med én række pr. bestilling i alle statusser.

const TZ = `'Europe/Copenhagen'`;

const LABEL = {
  channel: `CASE p.channel WHEN 'nets_test' THEN 'Nets testmiljø' WHEN 'simulated' THEN 'Simuleret' ELSE 'Ukendt' END`,
  guestType: (col) =>
    `CASE ${col} WHEN 'internal' THEN 'Intern' WHEN 'external' THEN 'Ekstern' ELSE 'Ukendt' END`,
  method: `CASE p.method WHEN 'card' THEN 'Kort' WHEN 'mobilepay' THEN 'MobilePay' WHEN 'apple_pay' THEN 'Apple Pay' ELSE 'Ukendt' END`,
  salesType: `CASE pi.sales_type WHEN 'lunch' THEN 'Frokost' WHEN 'takeaway' THEN 'Takeaway' WHEN 'other' THEN 'Andet' ELSE 'Ukendt' END`,
  fulfilment: `CASE o.fulfilment_status WHEN 'paid' THEN 'Betalt' WHEN 'ready' THEN 'Klar til afhentning'
                 WHEN 'collected' THEN 'Udleveret' WHEN 'not_collected' THEN 'Ikke afhentet' END`,
};

// Tidspunkt for den aktive udlevering (fortrudte udleveringer tæller ikke).
const COLLECTED_AT = `(SELECT max(c.changed_at) FROM takeaway_status_changes c
                        WHERE c.order_id = o.id AND c.to_status = 'collected' AND c.undone_at IS NULL)`;

const local = (expr) => `date_trunc('second', (${expr}) AT TIME ZONE ${TZ})`;

export const up = (pgm) => {
  pgm.sql(`
    CREATE OR REPLACE VIEW reporting.v_sales AS
    -- Frokost fra appen (uændret fra fase 1; K3)
    SELECT 'App'::text                                   AS source,
           'Ja'::text                                    AS is_test,
           ${LABEL.channel}                              AS payment_channel,
           'Frokost'::text                               AS sales_type,
           h.code                                        AS hub,
           sp.name                                       AS sales_point,
           ${LABEL.guestType('p.guest_type')}            AS guest_type,
           ${LABEL.method}                               AS payment_method,
           1                                             AS quantity,
           p.amount_ore::bigint                          AS amount_ore,
           round(p.amount_ore / 100.0, 2)                AS amount_dkk,
           date_trunc('month', pc.confirmed_at AT TIME ZONE ${TZ})::date AS period_month,
           (pc.confirmed_at AT TIME ZONE ${TZ})::date    AS sales_date,
           (pc.confirmed_at AT TIME ZONE ${TZ})          AS occurred_at_local,
           h.code                                        AS pickup_hub,
           NULL::text                                    AS fulfilment_status
      FROM payments p
      JOIN payment_confirmations pc ON pc.payment_id = p.id
      JOIN sales_points sp ON sp.id = p.sales_point_id
      JOIN hubs h ON h.id = sp.hub_id
     WHERE p.status = 'confirmed' AND p.purpose = 'lunch'
    UNION ALL
    -- Historiske kassedata; takeaway-PLU'er vises som Takeaway med afhentnings-HUB'en fra varenavnet
    SELECT 'Historisk import', 'Nej', 'Ukendt',
           ${LABEL.salesType},
           h.code, sp.name,
           ${LABEL.guestType('pi.guest_type')},
           'Ukendt',
           hm.quantity, hm.amount_ore, round(hm.amount_ore / 100.0, 2),
           ir.period_month, NULL::date, NULL::timestamp,
           COALESCE(ph.code, CASE WHEN pi.sales_type = 'lunch' THEN h.code ELSE 'Ukendt' END),
           NULL::text
      FROM historical_monthly_sales hm
      JOIN import_runs ir ON ir.id = hm.import_run_id
      JOIN pos_items pi ON pi.plu_code = hm.plu_code
      LEFT JOIN hubs ph ON ph.id = pi.pickup_hub_id
      JOIN sales_points sp ON sp.id = ir.sales_point_id
      JOIN hubs h ON h.id = sp.hub_id
    UNION ALL
    -- Fase 2: én række pr. linje i en betalt takeaway-bestilling
    SELECT 'App', 'Ja',
           ${LABEL.channel},
           'Takeaway',
           h.code, sp.name,
           ${LABEL.guestType('p.guest_type')},
           ${LABEL.method},
           l.quantity::int, (l.quantity * l.unit_price_ore)::bigint,
           round(l.quantity * l.unit_price_ore / 100.0, 2),
           date_trunc('month', o.pickup_at AT TIME ZONE ${TZ})::date,
           o.pickup_date,
           (pc.confirmed_at AT TIME ZONE ${TZ}),
           h.code,
           ${LABEL.fulfilment}
      FROM takeaway_orders o
      JOIN takeaway_order_lines l ON l.order_id = o.id
      JOIN payments p ON p.id = o.payment_id
      JOIN payment_confirmations pc ON pc.payment_id = p.id
      JOIN sales_points sp ON sp.id = o.sales_point_id
      JOIN hubs h ON h.id = sp.hub_id
     WHERE o.fulfilment_status IS NOT NULL;

    -- v_app_payments: samme kolonner; purpose viser nu også Takeaway.
    CREATE OR REPLACE VIEW reporting.v_app_payments AS
    SELECT p.id                                       AS payment_id,
           'App'::text                                AS source,
           'Ja'::text                                 AS is_test,
           CASE p.purpose WHEN 'lunch' THEN 'Frokost' WHEN 'takeaway' THEN 'Takeaway' ELSE 'Ukendt' END AS purpose,
           CASE p.status WHEN 'pending' THEN 'Afventer bekræftelse' WHEN 'confirmed' THEN 'Betalt'
             WHEN 'declined' THEN 'Afvist' WHEN 'cancelled' THEN 'Annulleret' WHEN 'expired' THEN 'Udløbet'
             ELSE 'Ukendt' END                         AS status,
           ${LABEL.channel}                          AS payment_channel,
           ${LABEL.method}                           AS payment_method,
           ${LABEL.guestType('p.guest_type')}        AS guest_type,
           h.code                                     AS hub,
           sp.name                                    AS sales_point,
           p.amount_ore::bigint                       AS amount_ore,
           round(p.amount_ore / 100.0, 2)             AS amount_dkk,
           (p.created_at AT TIME ZONE ${TZ})          AS created_at_local,
           (pc.confirmed_at AT TIME ZONE ${TZ})       AS confirmed_at_local,
           (coalesce(pc.confirmed_at, p.created_at) AT TIME ZONE ${TZ})::date AS sales_date
      FROM payments p
      JOIN sales_points sp ON sp.id = p.sales_point_id
      JOIN hubs h ON h.id = sp.hub_id
      LEFT JOIN payment_confirmations pc ON pc.payment_id = p.id;

    -- Én række pr. takeaway-bestilling i alle statusser (FR-028, FR-030, GAP G4)
    CREATE VIEW reporting.v_takeaway_orders AS
    SELECT o.id                                         AS order_id,
           'App'::text                                  AS source,
           'Ja'::text                                   AS is_test,
           ${LABEL.channel}                             AS payment_channel,
           h.code                                       AS hub,
           sp.name                                      AS sales_point,
           ${LABEL.guestType('p.guest_type')}           AS guest_type,
           ${LABEL.method}                              AS payment_method,
           p.amount_ore::bigint                         AS amount_ore,
           round(p.amount_ore / 100.0, 2)               AS amount_dkk,
           (SELECT COALESCE(sum(l.quantity), 0) FROM takeaway_order_lines l WHERE l.order_id = o.id)::int AS quantity,
           ${local('o.created_at')}                     AS ordered_at_local,
           ${local('o.pickup_at')}                      AS pickup_at_local,
           o.pickup_date                                AS pickup_date,
           CASE WHEN o.fulfilment_status = 'collected' THEN ${local(COLLECTED_AT)} END AS collected_at_local,
           COALESCE(${LABEL.fulfilment},
                    CASE p.status WHEN 'pending' THEN 'Afventer betaling'
                                  WHEN 'confirmed' THEN 'Afventer betaling'
                                  ELSE 'Ikke gennemført' END) AS status
      FROM takeaway_orders o
      JOIN payments p ON p.id = o.payment_id
      JOIN sales_points sp ON sp.id = o.sales_point_id
      JOIN hubs h ON h.id = sp.hub_id;

    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tableau_reader') THEN
        GRANT SELECT ON reporting.v_takeaway_orders TO tableau_reader;
        GRANT SELECT ON reporting.v_sales TO tableau_reader;
      END IF;
    END
    $$;
  `);
};

export const down = (pgm) => {
  pgm.sql(`DROP VIEW reporting.v_takeaway_orders;`);
  // v_sales gendannes af migration 005's definition, hvis der rulles helt tilbage.
};
