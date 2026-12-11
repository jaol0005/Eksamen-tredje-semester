export async function up(pgm) {
  pgm.sql(`
    ALTER TABLE outlets ADD COLUMN lunch_open time NOT NULL DEFAULT '11:00';
    ALTER TABLE outlets ADD CONSTRAINT outlets_lunch_hours CHECK (lunch_open < lunch_close);
    ALTER TABLE payments ADD COLUMN request_key text;
    CREATE UNIQUE INDEX payments_user_request_key_idx ON payments(user_id,request_key) WHERE request_key IS NOT NULL;
    CREATE TABLE outlet_closures (
      outlet_id uuid NOT NULL REFERENCES outlets(id),
      service_date date NOT NULL,
      reason text NOT NULL DEFAULT '',
      PRIMARY KEY (outlet_id, service_date)
    );
    CREATE TABLE lunch_tickets (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      purchase_id uuid NOT NULL REFERENCES lunch_purchases(id),
      service_date date NOT NULL,
      valid_from timestamptz NOT NULL,
      valid_until timestamptz NOT NULL,
      internal_count integer NOT NULL CHECK (internal_count BETWEEN 0 AND 1),
      external_count integer NOT NULL CHECK (external_count BETWEEN 0 AND 20),
      internal_unit_ore integer CHECK (internal_unit_ore > 0),
      external_unit_ore integer CHECK (external_unit_ore > 0),
      amount_ore integer NOT NULL CHECK (amount_ore > 0),
      CHECK (internal_count + external_count > 0),
      CHECK (valid_until > valid_from),
      CHECK (amount_ore = internal_count * COALESCE(internal_unit_ore,0) + external_count * COALESCE(external_unit_ore,0)),
      UNIQUE (purchase_id, service_date)
    );
    CREATE INDEX lunch_tickets_service_date_idx ON lunch_tickets(service_date);

    CREATE OR REPLACE VIEW reporting.v_sales AS
      SELECT 'App'::text AS source,p.is_test,p.purpose AS sales_type,h.name AS hub,o.name AS outlet,
        line.guest_type,p.method AS payment_method,line.quantity,line.amount_ore,line.amount_ore/100.0 AS amount_dkk,
        date_trunc('month',p.confirmed_at AT TIME ZONE 'Europe/Copenhagen')::date AS period_month,
        line.sales_date,p.confirmed_at AT TIME ZONE 'Europe/Copenhagen' AS occurred_at_local
      FROM payments p JOIN lunch_purchases lp ON lp.payment_id=p.id JOIN outlets o ON o.id=p.outlet_id JOIN hubs h ON h.id=o.hub_id
      CROSS JOIN LATERAL (
        SELECT t.service_date AS sales_date, v.guest_type,v.quantity,v.amount_ore FROM lunch_tickets t
        CROSS JOIN LATERAL (VALUES ('internal'::text,t.internal_count,t.internal_count*COALESCE(t.internal_unit_ore,0)),('external'::text,t.external_count,t.external_count*COALESCE(t.external_unit_ore,0))) v(guest_type,quantity,amount_ore)
        WHERE t.purchase_id=lp.id
        UNION ALL
        SELECT lp.service_date,v.guest_type,v.quantity,v.amount_ore FROM (VALUES
          ('internal'::text,COALESCE(lp.internal_count,CASE WHEN p.guest_type='internal' THEN 1 ELSE 0 END),COALESCE(lp.internal_count*lp.internal_unit_ore,CASE WHEN p.guest_type='internal' THEN p.amount_ore ELSE 0 END)),
          ('external'::text,COALESCE(lp.external_count,CASE WHEN p.guest_type='external' THEN 1 ELSE 0 END),COALESCE(lp.external_count*lp.external_unit_ore,CASE WHEN p.guest_type='external' THEN p.amount_ore ELSE 0 END))
        ) v(guest_type,quantity,amount_ore) WHERE NOT EXISTS (SELECT 1 FROM lunch_tickets t WHERE t.purchase_id=lp.id)
      ) line WHERE p.status='confirmed' AND line.quantity>0
      UNION ALL
      SELECT 'Historisk import'::text,false,hs.sales_type,COALESCE(h.name,'Ukendt'),COALESCE(o.name,'Ukendt'),
        COALESCE(hs.guest_type,'Ukendt'),'Ukendt'::text,hs.quantity,hs.amount_ore,hs.amount_ore/100.0,hs.period_month,
        NULL::date,NULL::timestamp FROM historical_sales hs LEFT JOIN outlets o ON o.id=hs.outlet_id LEFT JOIN hubs h ON h.id=o.hub_id;
    CREATE OR REPLACE VIEW reporting.v_daily_sales AS
      SELECT 'App'::text AS source,true AS is_test,'lunch'::text AS sales_type,hub,outlet,sales_date,sum(quantity)::integer AS quantity
      FROM reporting.v_sales WHERE source='App' GROUP BY hub,outlet,sales_date
      UNION ALL
      SELECT 'Historisk import'::text,false,hds.sales_type,COALESCE(h.name,'Ukendt'),COALESCE(o.name,'Ukendt'),hds.sales_date,sum(hds.quantity)::integer
      FROM historical_daily_sales hds LEFT JOIN outlets o ON o.id=hds.outlet_id LEFT JOIN hubs h ON h.id=o.hub_id
      GROUP BY hds.sales_type,h.name,o.name,hds.sales_date;
  `);
}
export async function down() { throw new Error('Migrationen indeholder betalingsdata og må ikke rulles tilbage automatisk.'); }
