// Skemaet reporting til Tableau (data-model-fase1.md, "Reporting"; FR-029, FR-032–FR-034, C5,
// C6, R10). Kolonnenavnene er engelske, og værdierne er danske visningsnavne. Manglende værdier
// vises som "Ukendt". Appdelen filtrerer på purpose = 'lunch', så senere formål (takeaway) ikke
// tælles som frokost (plan2.md K3). Tableau-rollen får kun USAGE og SELECT her; views kører med
// ejerens rettigheder, så rollen behøver ingen adgang til public.
// Fase 2 må tilføje kolonner til sidst med CREATE OR REPLACE VIEW.

const TZ = `'Europe/Copenhagen'`;

const LABELS = {
  channel: `CASE p.channel WHEN 'nets_test' THEN 'Nets testmiljø' WHEN 'simulated' THEN 'Simuleret' ELSE 'Ukendt' END`,
  guestType: (col) =>
    `CASE ${col} WHEN 'internal' THEN 'Intern' WHEN 'external' THEN 'Ekstern' ELSE 'Ukendt' END`,
  method: `CASE p.method WHEN 'card' THEN 'Kort' WHEN 'mobilepay' THEN 'MobilePay' WHEN 'apple_pay' THEN 'Apple Pay' ELSE 'Ukendt' END`,
  status: `CASE p.status WHEN 'pending' THEN 'Afventer bekræftelse' WHEN 'confirmed' THEN 'Betalt'
             WHEN 'declined' THEN 'Afvist' WHEN 'cancelled' THEN 'Annulleret' WHEN 'expired' THEN 'Udløbet'
             ELSE 'Ukendt' END`,
  purpose: `CASE p.purpose WHEN 'lunch' THEN 'Frokost' ELSE 'Ukendt' END`,
  salesType: `CASE pi.sales_type WHEN 'lunch' THEN 'Frokost' WHEN 'other' THEN 'Andet' ELSE 'Ukendt' END`,
};

export const up = (pgm) => {
  pgm.sql(`
    CREATE SCHEMA reporting;

    -- Bekræftede frokostbetalinger fra appen (én pr. køb) og importerede månedstal.
    CREATE VIEW reporting.v_sales AS
    SELECT 'App'::text                                   AS source,
           'Ja'::text                                    AS is_test,
           ${LABELS.channel}                             AS payment_channel,
           'Frokost'::text                               AS sales_type,
           h.code                                        AS hub,
           sp.name                                       AS sales_point,
           ${LABELS.guestType('p.guest_type')}           AS guest_type,
           ${LABELS.method}                              AS payment_method,
           1                                             AS quantity,
           p.amount_ore::bigint                          AS amount_ore,
           round(p.amount_ore / 100.0, 2)                AS amount_dkk,
           date_trunc('month', pc.confirmed_at AT TIME ZONE ${TZ})::date AS period_month,
           (pc.confirmed_at AT TIME ZONE ${TZ})::date    AS sales_date,
           (pc.confirmed_at AT TIME ZONE ${TZ})          AS occurred_at_local
      FROM payments p
      JOIN payment_confirmations pc ON pc.payment_id = p.id
      JOIN sales_points sp ON sp.id = p.sales_point_id
      JOIN hubs h ON h.id = sp.hub_id
     WHERE p.status = 'confirmed' AND p.purpose = 'lunch'
    UNION ALL
    SELECT 'Historisk import', 'Nej', 'Ukendt',
           ${LABELS.salesType},
           h.code, sp.name,
           ${LABELS.guestType('pi.guest_type')},
           'Ukendt',
           hm.quantity, hm.amount_ore, round(hm.amount_ore / 100.0, 2),
           ir.period_month, NULL::date, NULL::timestamp
      FROM historical_monthly_sales hm
      JOIN import_runs ir ON ir.id = hm.import_run_id
      JOIN pos_items pi ON pi.plu_code = hm.plu_code
      JOIN sales_points sp ON sp.id = ir.sales_point_id
      JOIN hubs h ON h.id = sp.hub_id;

    -- Alle appbetalinger uanset status (FR-029, SC-007).
    CREATE VIEW reporting.v_app_payments AS
    SELECT p.id                                       AS payment_id,
           'App'::text                                AS source,
           'Ja'::text                                 AS is_test,
           ${LABELS.purpose}                          AS purpose,
           ${LABELS.status}                           AS status,
           ${LABELS.channel}                          AS payment_channel,
           ${LABELS.method}                           AS payment_method,
           ${LABELS.guestType('p.guest_type')}        AS guest_type,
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

    -- Frokoster pr. HUB, salgssted og dag for begge kilder (FR-034).
    CREATE VIEW reporting.v_daily_sales AS
    SELECT 'App'::text AS source, h.code AS hub, sp.name AS sales_point,
           (pc.confirmed_at AT TIME ZONE ${TZ})::date AS sales_date,
           count(*)::bigint AS lunches
      FROM payments p
      JOIN payment_confirmations pc ON pc.payment_id = p.id
      JOIN sales_points sp ON sp.id = p.sales_point_id
      JOIN hubs h ON h.id = sp.hub_id
     WHERE p.status = 'confirmed' AND p.purpose = 'lunch'
     GROUP BY h.code, sp.name, (pc.confirmed_at AT TIME ZONE ${TZ})::date
    UNION ALL
    SELECT 'Historisk import', h.code, sp.name, hd.sales_date, sum(hd.quantity)::bigint
      FROM historical_daily_sales hd
      JOIN pos_items pi ON pi.plu_code = hd.plu_code AND pi.sales_type = 'lunch'
      JOIN import_runs ir ON ir.id = hd.import_run_id
      JOIN sales_points sp ON sp.id = ir.sales_point_id
      JOIN hubs h ON h.id = sp.hub_id
     GROUP BY h.code, sp.name, hd.sales_date;

    -- Transaktioner pr. kvarter i frokosttiden 11.00–13.45 (12 kvarterer, også dem med 0).
    CREATE VIEW reporting.v_quarter_activity AS
    WITH quarters AS (
      SELECT (time '11:00' + n * interval '15 minutes')::time AS q
        FROM generate_series(0, 11) AS n
    ),
    app AS (
      SELECT p.sales_point_id,
             date_trunc('month', pc.confirmed_at AT TIME ZONE ${TZ})::date AS period_month,
             (date_trunc('hour', pc.confirmed_at AT TIME ZONE ${TZ})
               + floor(extract(minute FROM pc.confirmed_at AT TIME ZONE ${TZ}) / 15)
                 * interval '15 minutes')::time AS q
        FROM payments p
        JOIN payment_confirmations pc ON pc.payment_id = p.id
       WHERE p.status = 'confirmed' AND p.purpose = 'lunch'
    ),
    app_periods AS (SELECT DISTINCT sales_point_id, period_month FROM app)
    SELECT 'App'::text AS source, h.code AS hub, sp.name AS sales_point, ap.period_month,
           to_char(qs.q, 'HH24.MI') AS quarter_start,
           (SELECT count(*) FROM app a
             WHERE a.sales_point_id = ap.sales_point_id AND a.period_month = ap.period_month
               AND a.q = qs.q)::bigint AS transactions,
           qs.q AS quarter_start_time
      FROM app_periods ap
      CROSS JOIN quarters qs
      JOIN sales_points sp ON sp.id = ap.sales_point_id
      JOIN hubs h ON h.id = sp.hub_id
    UNION ALL
    SELECT 'Historisk import', h.code, sp.name, ir.period_month,
           to_char(qs.q, 'HH24.MI'),
           coalesce(hq.transactions, 0)::bigint,
           qs.q
      FROM import_runs ir
      CROSS JOIN quarters qs
      LEFT JOIN historical_quarter_activity hq
             ON hq.import_run_id = ir.id AND hq.quarter_start_local = qs.q
      JOIN sales_points sp ON sp.id = ir.sales_point_id
      JOIN hubs h ON h.id = sp.hub_id;

    -- HUB, salgssted og antal salgssteder pr. HUB (note om HUB1, FR-033).
    CREATE VIEW reporting.v_sales_points AS
    SELECT h.code AS hub,
           sp.name AS sales_point,
           CASE WHEN sp.active AND h.active THEN 'Ja' ELSE 'Nej' END AS active,
           count(*) FILTER (WHERE sp.active) OVER (PARTITION BY h.id) AS sales_points_in_hub
      FROM sales_points sp
      JOIN hubs h ON h.id = sp.hub_id;

    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tableau_reader') THEN
        GRANT USAGE ON SCHEMA reporting TO tableau_reader;
        GRANT SELECT ON ALL TABLES IN SCHEMA reporting TO tableau_reader;
        ALTER DEFAULT PRIVILEGES IN SCHEMA reporting GRANT SELECT ON TABLES TO tableau_reader;
      END IF;
    END
    $$;
  `);
};

export const down = (pgm) => {
  pgm.sql(`DROP SCHEMA reporting CASCADE;`);
};
