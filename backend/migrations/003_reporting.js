export async function up(pgm) {
  pgm.sql(`
    CREATE TABLE import_runs (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      file_name text NOT NULL,
      file_sha256 text NOT NULL UNIQUE,
      outlet_id uuid NOT NULL REFERENCES outlets(id),
      period_month date NOT NULL CHECK (extract(day FROM period_month)=1),
      imported_at timestamptz NOT NULL DEFAULT now(),
      row_count integer NOT NULL DEFAULT 0 CHECK (row_count>=0)
    );
    CREATE TABLE historical_sales (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      import_run_id uuid NOT NULL REFERENCES import_runs(id) ON DELETE CASCADE,
      outlet_id uuid NOT NULL REFERENCES outlets(id),
      period_month date NOT NULL,
      plu_code text NOT NULL,
      item_name text NOT NULL,
      sales_type text NOT NULL CHECK (sales_type IN ('lunch','other','takeaway')),
      guest_type text CHECK (guest_type IN ('internal','external')),
      quantity integer NOT NULL CHECK (quantity>=0),
      amount_ore integer NOT NULL CHECK (amount_ore>=0),
      source text NOT NULL DEFAULT 'import' CHECK (source='import'),
      UNIQUE(outlet_id,period_month,plu_code)
    );
    CREATE TABLE historical_daily_sales (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      import_run_id uuid NOT NULL REFERENCES import_runs(id) ON DELETE CASCADE,
      outlet_id uuid NOT NULL REFERENCES outlets(id),
      sales_date date NOT NULL,
      plu_code text NOT NULL,
      sales_type text NOT NULL CHECK (sales_type IN ('lunch','other','takeaway')),
      guest_type text CHECK (guest_type IN ('internal','external')),
      quantity integer NOT NULL CHECK (quantity>=0),
      UNIQUE(outlet_id,sales_date,plu_code)
    );
    CREATE TABLE historical_quarter_activity (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      import_run_id uuid NOT NULL REFERENCES import_runs(id) ON DELETE CASCADE,
      outlet_id uuid NOT NULL REFERENCES outlets(id),
      period_month date NOT NULL,
      quarter_start_local time NOT NULL,
      transactions integer NOT NULL CHECK (transactions>=0),
      UNIQUE(outlet_id,period_month,quarter_start_local)
    );

    CREATE SCHEMA reporting;
    DO $$ BEGIN CREATE ROLE tableau_reader NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    REVOKE ALL ON SCHEMA public FROM tableau_reader;
    GRANT USAGE ON SCHEMA reporting TO tableau_reader;

    CREATE VIEW reporting.v_sales AS
      SELECT 'App'::text AS source,p.is_test,p.purpose AS sales_type,h.name AS hub,o.name AS outlet,
        p.guest_type,p.method AS payment_method,1::integer AS quantity,p.amount_ore,
        p.amount_ore/100.0 AS amount_dkk,date_trunc('month',p.confirmed_at AT TIME ZONE 'Europe/Copenhagen')::date AS period_month,
        lp.service_date AS sales_date,p.confirmed_at AT TIME ZONE 'Europe/Copenhagen' AS occurred_at_local
      FROM payments p JOIN lunch_purchases lp ON lp.payment_id=p.id JOIN outlets o ON o.id=p.outlet_id JOIN hubs h ON h.id=o.hub_id
      WHERE p.status='confirmed'
      UNION ALL
      SELECT 'Historisk import'::text,false,hs.sales_type,COALESCE(h.name,'Ukendt'),COALESCE(o.name,'Ukendt'),
        COALESCE(hs.guest_type,'Ukendt'),'Ukendt'::text,hs.quantity,hs.amount_ore,hs.amount_ore/100.0,hs.period_month,
        NULL::date,NULL::timestamp
      FROM historical_sales hs LEFT JOIN outlets o ON o.id=hs.outlet_id LEFT JOIN hubs h ON h.id=o.hub_id;

    CREATE VIEW reporting.v_daily_sales AS
      SELECT 'App'::text AS source,true AS is_test,'lunch'::text AS sales_type,h.name AS hub,o.name AS outlet,
        lp.service_date AS sales_date,count(*)::integer AS quantity
      FROM lunch_purchases lp JOIN payments p ON p.id=lp.payment_id JOIN outlets o ON o.id=p.outlet_id JOIN hubs h ON h.id=o.hub_id
      WHERE p.status='confirmed' GROUP BY h.name,o.name,lp.service_date
      UNION ALL
      SELECT 'Historisk import'::text,false,hds.sales_type,COALESCE(h.name,'Ukendt'),COALESCE(o.name,'Ukendt'),hds.sales_date,sum(hds.quantity)::integer
      FROM historical_daily_sales hds LEFT JOIN outlets o ON o.id=hds.outlet_id LEFT JOIN hubs h ON h.id=o.hub_id
      GROUP BY hds.sales_type,h.name,o.name,hds.sales_date;

    CREATE VIEW reporting.v_quarter_activity AS
      SELECT h.name AS hub,o.name AS outlet,hqa.period_month,hqa.quarter_start_local,
        to_char(hqa.quarter_start_local,'HH24:MI') AS quarter_label,hqa.transactions
      FROM historical_quarter_activity hqa JOIN outlets o ON o.id=hqa.outlet_id JOIN hubs h ON h.id=o.hub_id
      WHERE hqa.quarter_start_local BETWEEN time '11:00' AND time '13:45';

    CREATE VIEW reporting.v_outlets AS
      SELECT h.code AS hub_code,h.name AS hub,o.name AS outlet,count(*) OVER (PARTITION BY h.id)::integer AS outlets_in_hub
      FROM hubs h JOIN outlets o ON o.hub_id=h.id WHERE h.active AND o.active;

    REVOKE ALL ON ALL TABLES IN SCHEMA reporting FROM tableau_reader;
    GRANT SELECT ON reporting.v_sales,reporting.v_daily_sales,reporting.v_quarter_activity,reporting.v_outlets TO tableau_reader;
  `);
}

export async function down(pgm) {
  pgm.sql(`DROP SCHEMA IF EXISTS reporting CASCADE; DROP TABLE IF EXISTS historical_quarter_activity,historical_daily_sales,historical_sales,import_runs CASCADE;`);
}
