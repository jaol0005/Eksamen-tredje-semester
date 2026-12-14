import { pool } from '../../db/index.js';

export async function priceFor(productId, guestType, at = new Date(), client = pool) {
  const { rows } = await client.query(`SELECT amount_ore FROM prices
    WHERE product_id=$1 AND guest_type=$2 AND valid_from <= $3
      AND (valid_to IS NULL OR valid_to > $3) ORDER BY valid_from DESC LIMIT 1`, [productId, guestType, at]);
  if (!rows[0]) throw Object.assign(new Error('Der er ingen aktiv pris for produktet.'), { status: 409, code: 'PRICE_UNAVAILABLE' });
  return rows[0].amount_ore;
}

export async function getProducts(kind = 'lunch', guestType, at = new Date(), client = pool) {
  const { rows } = await client.query(`SELECT p.id,p.kind,p.name,p.description,p.active,
      pr.amount_ore AS "amountOre", pr.guest_type AS "guestType"
    FROM products p JOIN prices pr ON pr.product_id=p.id
    WHERE p.active=true AND p.kind=$1 AND pr.guest_type=$2
      AND pr.valid_from <= $3 AND (pr.valid_to IS NULL OR pr.valid_to > $3)
    ORDER BY p.name`, [kind, guestType, at]);
  return rows;
}
