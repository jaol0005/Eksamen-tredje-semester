export async function up(pgm) {
  pgm.sql(`
    ALTER TABLE outlets ADD COLUMN lunch_close time NOT NULL DEFAULT '14:00';
    UPDATE outlets o SET lunch_close='13:30' FROM hubs h WHERE o.hub_id=h.id AND h.code='HUB1';
    ALTER TABLE lunch_purchases
      ADD COLUMN internal_count integer CHECK (internal_count BETWEEN 0 AND 1),
      ADD COLUMN external_count integer CHECK (external_count BETWEEN 0 AND 20),
      ADD COLUMN internal_unit_ore integer CHECK (internal_unit_ore > 0),
      ADD COLUMN external_unit_ore integer CHECK (external_unit_ore > 0),
      ADD COLUMN receipt_expires_at timestamptz,
      ADD CONSTRAINT lunch_counts_together CHECK ((internal_count IS NULL AND external_count IS NULL) OR
        (internal_count IS NOT NULL AND external_count IS NOT NULL AND internal_count + external_count > 0));

    CREATE OR REPLACE VIEW reporting.v_sales AS
      SELECT 'App'::text AS source,p.is_test,p.purpose AS sales_type,h.name AS hub,o.name AS outlet,
        line.guest_type,p.method AS payment_method,line.quantity,line.amount_ore,
        line.amount_ore/100.0 AS amount_dkk,date_trunc('month',p.confirmed_at AT TIME ZONE 'Europe/Copenhagen')::date AS period_month,
        lp.service_date AS sales_date,p.confirmed_at AT TIME ZONE 'Europe/Copenhagen' AS occurred_at_local
      FROM payments p JOIN lunch_purchases lp ON lp.payment_id=p.id JOIN outlets o ON o.id=p.outlet_id JOIN hubs h ON h.id=o.hub_id
      CROSS JOIN LATERAL (VALUES
        ('internal'::text,COALESCE(lp.internal_count,CASE WHEN p.guest_type='internal' THEN 1 ELSE 0 END),COALESCE(lp.internal_count*lp.internal_unit_ore,CASE WHEN p.guest_type='internal' THEN p.amount_ore ELSE 0 END)),
        ('external'::text,COALESCE(lp.external_count,CASE WHEN p.guest_type='external' THEN 1 ELSE 0 END),COALESCE(lp.external_count*lp.external_unit_ore,CASE WHEN p.guest_type='external' THEN p.amount_ore ELSE 0 END))
      ) AS line(guest_type,quantity,amount_ore) WHERE p.status='confirmed' AND line.quantity>0
      UNION ALL
      SELECT 'Historisk import'::text,false,hs.sales_type,COALESCE(h.name,'Ukendt'),COALESCE(o.name,'Ukendt'),
        COALESCE(hs.guest_type,'Ukendt'),'Ukendt'::text,hs.quantity,hs.amount_ore,hs.amount_ore/100.0,hs.period_month,
        NULL::date,NULL::timestamp
      FROM historical_sales hs LEFT JOIN outlets o ON o.id=hs.outlet_id LEFT JOIN hubs h ON h.id=o.hub_id;

    CREATE OR REPLACE VIEW reporting.v_daily_sales AS
      SELECT 'App'::text AS source,true AS is_test,'lunch'::text AS sales_type,h.name AS hub,o.name AS outlet,
        lp.service_date AS sales_date,sum(COALESCE(lp.internal_count+lp.external_count,1))::integer AS quantity
      FROM lunch_purchases lp JOIN payments p ON p.id=lp.payment_id JOIN outlets o ON o.id=p.outlet_id JOIN hubs h ON h.id=o.hub_id
      WHERE p.status='confirmed' GROUP BY h.name,o.name,lp.service_date
      UNION ALL
      SELECT 'Historisk import'::text,false,hds.sales_type,COALESCE(h.name,'Ukendt'),COALESCE(o.name,'Ukendt'),hds.sales_date,sum(hds.quantity)::integer
      FROM historical_daily_sales hds LEFT JOIN outlets o ON o.id=hds.outlet_id LEFT JOIN hubs h ON h.id=o.hub_id
      GROUP BY hds.sales_type,h.name,o.name,hds.sales_date;

    CREATE VIEW reporting.v_lunch_transactions AS
      SELECT p.id AS transaction_id,p.status,p.confirmed_at,p.amount_ore,p.is_test,h.name AS hub,o.name AS outlet,
        COALESCE(lp.internal_count,CASE WHEN p.guest_type='internal' THEN 1 ELSE 0 END) AS internal_count,
        COALESCE(lp.external_count,CASE WHEN p.guest_type='external' THEN 1 ELSE 0 END) AS external_count
      FROM payments p JOIN lunch_purchases lp ON lp.payment_id=p.id JOIN outlets o ON o.id=p.outlet_id JOIN hubs h ON h.id=o.hub_id;
    GRANT SELECT ON reporting.v_lunch_transactions TO tableau_reader;
  `);
}
export async function down() { throw new Error('Migrationen indeholder betalingsdata og må ikke rulles tilbage automatisk.'); }
