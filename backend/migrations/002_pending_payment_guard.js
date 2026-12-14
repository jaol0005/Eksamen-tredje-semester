export async function up(pgm) {
  pgm.sql(`
    ALTER TABLE payments ADD COLUMN checkout_url text;
    CREATE UNIQUE INDEX payments_one_pending_lunch_per_user_outlet
      ON payments(user_id,outlet_id,purpose) WHERE status='pending';
  `);
}

export async function down(pgm) {
  pgm.sql(`
    DROP INDEX IF EXISTS payments_one_pending_lunch_per_user_outlet;
    ALTER TABLE payments DROP COLUMN IF EXISTS checkout_url;
  `);
}
