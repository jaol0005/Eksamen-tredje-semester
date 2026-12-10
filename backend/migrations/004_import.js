// Historiske kassedata fra kassesystemets Excel-filer (data-model-fase1.md, "Historiske
// kassedata"; FR-031, FR-031a, C5, C9). Filerne har kun summerede tal, så der er tre
// faktatabeller. Salgssted og måned står kun i import_runs (3NF). Importen skriver aldrig i
// appens tabeller (payments, payment_confirmations, lunch_purchases).

export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE pos_items (
      plu_code   text PRIMARY KEY,
      item_name  text NULL,
      sales_type text NOT NULL DEFAULT 'other',
      guest_type text NULL,
      CONSTRAINT pos_items_sales_type_check CHECK (sales_type IN ('lunch', 'other')),
      CONSTRAINT pos_items_guest_type_check
        CHECK (guest_type IS NULL OR guest_type IN ('internal', 'external'))
    );

    CREATE TABLE import_runs (
      id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      file_name      text NOT NULL,
      file_sha256    text NOT NULL UNIQUE,
      sales_point_id uuid NOT NULL REFERENCES sales_points (id) ON DELETE RESTRICT,
      period_month   date NOT NULL,
      imported_at    timestamptz NOT NULL DEFAULT now(),
      monthly_rows   integer NOT NULL DEFAULT 0,
      daily_rows     integer NOT NULL DEFAULT 0,
      quarter_rows   integer NOT NULL DEFAULT 0,
      CONSTRAINT import_runs_period_month_check
        CHECK (period_month = date_trunc('month', period_month)::date),
      -- Én fil pr. salgssted og måned.
      CONSTRAINT import_runs_sales_point_month_key UNIQUE (sales_point_id, period_month)
    );

    CREATE TABLE historical_monthly_sales (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      import_run_id uuid NOT NULL REFERENCES import_runs (id) ON DELETE RESTRICT,
      plu_code      text NOT NULL REFERENCES pos_items (plu_code) ON DELETE RESTRICT,
      quantity      integer NOT NULL,
      amount_ore    bigint NOT NULL,
      source        text NOT NULL DEFAULT 'historical_import',
      CONSTRAINT historical_monthly_sales_source_check CHECK (source = 'historical_import'),
      CONSTRAINT historical_monthly_sales_quantity_check CHECK (quantity >= 0),
      CONSTRAINT historical_monthly_sales_run_plu_key UNIQUE (import_run_id, plu_code)
    );

    CREATE TABLE historical_daily_sales (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      import_run_id uuid NOT NULL REFERENCES import_runs (id) ON DELETE RESTRICT,
      sales_date    date NOT NULL,
      plu_code      text NOT NULL REFERENCES pos_items (plu_code) ON DELETE RESTRICT,
      quantity      integer NOT NULL,
      CONSTRAINT historical_daily_sales_quantity_check CHECK (quantity >= 0),
      CONSTRAINT historical_daily_sales_run_date_plu_key UNIQUE (import_run_id, sales_date, plu_code)
    );

    -- Kvarterets start i dansk klokkeslæt; filerne har ingen tidspunkter pr. transaktion (R9).
    CREATE TABLE historical_quarter_activity (
      id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      import_run_id       uuid NOT NULL REFERENCES import_runs (id) ON DELETE RESTRICT,
      quarter_start_local time NOT NULL,
      transactions        integer NOT NULL,
      CONSTRAINT historical_quarter_activity_transactions_check CHECK (transactions >= 0),
      CONSTRAINT historical_quarter_activity_quarter_check
        CHECK (extract(minute FROM quarter_start_local)::int % 15 = 0
               AND extract(second FROM quarter_start_local) = 0),
      CONSTRAINT historical_quarter_activity_run_quarter_key UNIQUE (import_run_id, quarter_start_local)
    );
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE historical_quarter_activity;
    DROP TABLE historical_daily_sales;
    DROP TABLE historical_monthly_sales;
    DROP TABLE import_runs;
    DROP TABLE pos_items;
  `);
};
