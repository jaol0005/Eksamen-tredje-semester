// Ordrenummer "T-042": fortløbende pr. salgssted og afhentningsdag (FR-014, research.md R6).
// Tildeles i den transaktion, der opretter bestillingen; rækkelåsen på takeaway_settings
// serialiserer samtidige bestillinger til samme salgssted.
export async function nextDailyNumber(client, outletId, pickupDate) {
  await client.query(`SELECT 1 FROM takeaway_settings WHERE outlet_id = $1 FOR UPDATE`, [outletId]);
  const { rows } = await client.query(
    `SELECT COALESCE(max(daily_number), 0) + 1 AS n FROM takeaway_orders WHERE outlet_id = $1 AND pickup_date = $2`,
    [outletId, pickupDate],
  );
  return rows[0].n;
}

export const formatOrderNumber = (n) => `T-${String(n).padStart(3, '0')}`;
