// Historiske kassedata og det read-only skema til Tableau (fase 1 T057; FR-024–FR-029, C5, C6).
// Kassedataene er aggregerede (måned, dag, kvarter), så de gemmes i tre faktatabeller (R8).
// Historiske data og appdata holdes i hver sin tabel og skelnes i viewet på kolonnen source.

export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE import_runs (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      file_name text NOT NULL,
      file_sha256 text NOT NULL UNIQUE,
      outlet_id uuid NOT NULL REFERENCES outlets(id),
      period_month date NOT NULL CHECK (extract(day FROM period_month) = 1),
      imported_at timestamptz NOT NULL DEFAULT now(),
      row_count integer NOT NULL DEFAULT 0
    );

    CREATE TABLE historical_sales (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      import_run_id uuid NOT NULL REFERENCES import_runs(id) ON DELETE CASCADE,
      outlet_id uuid NOT NULL REFERENCES outlets(id),
      period_month date NOT NULL,
      plu_code text NOT NULL,
      item_name text NOT NULL,
      sales_type text NOT NULL CHECK (sales_type IN ('lunch', 'other')),
      guest_type text CHECK (guest_type IN ('internal', 'external')),
      quantity integer NOT NULL,
      amount_ore integer NOT NULL,
      source text NOT NULL DEFAULT 'import' CHECK (source = 'import'),
      UNIQUE (outlet_id, period_month, plu_code)
    );

    CREATE TABLE historical_daily_sales (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      import_run_id uuid NOT NULL REFERENCES import_runs(id) ON DELETE CASCADE,
      outlet_id uuid NOT NULL REFERENCES outlets(id),
      sales_date date NOT NULL,
      plu_code text NOT NULL,
      sales_type text NOT NULL CHECK (sales_type IN ('lunch', 'other')),
      guest_type text CHECK (guest_type IN ('internal', 'external')),
      quantity integer NOT NULL,
      UNIQUE (outlet_id, sales_date, plu_code)
    );

    CREATE TABLE historical_quarter_activity (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      import_run_id uuid NOT NULL REFERENCES import_runs(id) ON DELETE CASCADE,
      outlet_id uuid NOT NULL REFERENCES outlets(id),
      period_month date NOT NULL,
      -- Dansk klokkeslæt: filerne har kun kvarterer pr. måned, ikke tidspunkter pr. transaktion
      quarter_start_local time NOT NULL,
      transactions integer NOT NULL,
      amount_ore integer NOT NULL DEFAULT 0,
      UNIQUE (outlet_id, period_month, quarter_start_local)
    );
  `);
  createReporting(pgm);
};

export function createReporting(pgm) {
  pgm.sql(`
    CREATE SCHEMA IF NOT EXISTS reporting;

    CREATE OR REPLACE VIEW reporting.v_outlets AS
    SELECT h.code AS hub, o.name AS outlet,
           count(*) OVER (PARTITION BY h.id) AS outlets_in_hub,
           o.active
    FROM outlets o JOIN hubs h ON h.id = o.hub_id;

    CREATE OR REPLACE VIEW reporting.v_sales AS
    SELECT 'App'::text AS source,
           p.is_test,
           CASE WHEN p.is_test THEN 'Ja' ELSE 'Nej' END AS test_payment,
           p.purpose AS sales_type,
           h.code AS hub,
           o.name AS outlet,
           p.guest_type,
           p.method AS payment_method,
           1 AS quantity,
           p.amount_ore,
           round(p.amount_ore / 100.0, 2) AS amount_dkk,
           date_trunc('month', p.confirmed_at AT TIME ZONE 'Europe/Copenhagen')::date AS period_month,
           (p.confirmed_at AT TIME ZONE 'Europe/Copenhagen')::date AS sales_date,
           (p.confirmed_at AT TIME ZONE 'Europe/Copenhagen') AS occurred_at_local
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
           s.period_month, NULL::date, NULL::timestamp
    FROM historical_sales s
    JOIN outlets o ON o.id = s.outlet_id
    JOIN hubs h ON h.id = o.hub_id;

    CREATE OR REPLACE VIEW reporting.v_daily_sales AS
    SELECT 'App'::text AS source, h.code AS hub, o.name AS outlet, p.purpose AS sales_type,
           (p.confirmed_at AT TIME ZONE 'Europe/Copenhagen')::date AS sales_date,
           count(*)::integer AS quantity
    FROM payments p JOIN outlets o ON o.id = p.outlet_id JOIN hubs h ON h.id = o.hub_id
    WHERE p.status = 'confirmed' AND p.purpose = 'lunch'
    GROUP BY h.code, o.name, p.purpose, (p.confirmed_at AT TIME ZONE 'Europe/Copenhagen')::date
    UNION ALL
    SELECT 'Historisk import', h.code, o.name, d.sales_type, d.sales_date, sum(d.quantity)::integer
    FROM historical_daily_sales d JOIN outlets o ON o.id = d.outlet_id JOIN hubs h ON h.id = o.hub_id
    WHERE d.sales_type = 'lunch'
    GROUP BY h.code, o.name, d.sales_type, d.sales_date;

    -- Visning d: kasseaktivitet pr. kvarter kl. 11.00–13.59 (12 kvarterer)
    CREATE OR REPLACE VIEW reporting.v_quarter_activity AS
    SELECT h.code AS hub, o.name AS outlet, q.period_month, q.quarter_start_local,
           to_char(q.quarter_start_local, 'HH24:MI') AS quarter_label,
           q.transactions, q.amount_ore
    FROM historical_quarter_activity q JOIN outlets o ON o.id = q.outlet_id JOIN hubs h ON h.id = o.hub_id
    WHERE q.quarter_start_local >= '11:00' AND q.quarter_start_local < '14:00';

    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tableau_reader') THEN
        CREATE ROLE tableau_reader NOLOGIN;
      END IF;
    END $$;
    REVOKE ALL ON SCHEMA public FROM tableau_reader;
    GRANT USAGE ON SCHEMA reporting TO tableau_reader;
    GRANT SELECT ON ALL TABLES IN SCHEMA reporting TO tableau_reader;
  `);
}

export const down = (pgm) => {
  pgm.sql(`
    DROP SCHEMA reporting CASCADE;
    DROP TABLE historical_quarter_activity, historical_daily_sales, historical_sales, import_runs;
  `);
};
