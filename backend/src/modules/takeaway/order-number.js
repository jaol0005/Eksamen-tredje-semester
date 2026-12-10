// Ordrenummeret "T-042" tildeles i bekræftelsens transaktion (FR-016, R4). Rækkelåsen i
// tælleren gør det sikkert ved samtidige bekræftelser, og nummeret rulles tilbage med
// transaktionen, så køkkenets numre er fortløbende pr. salgssted og dag.

/**
 * @param {{ query: Function }} tx
 * @param {string} salesPointId
 * @param {string} pickupDate dansk dato
 * @returns {Promise<number>}
 */
export async function nextOrderNumber(tx, salesPointId, pickupDate) {
  const { rows } = await tx.query(
    `INSERT INTO takeaway_order_counters (sales_point_id, pickup_date, last_number)
     VALUES ($1, $2, 1)
     ON CONFLICT (sales_point_id, pickup_date)
       DO UPDATE SET last_number = takeaway_order_counters.last_number + 1
     RETURNING last_number`,
    [salesPointId, pickupDate],
  );
  return rows[0].last_number;
}
