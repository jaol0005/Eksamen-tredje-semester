// Produkter og priser. Prisen findes altid her ud fra pristypen og tidspunktet – aldrig ud fra en værdi
// fra klienten (FR-004, FR-021, C5, research-fase1.md R3). Pristyper (prices.guest_type):
// 'internal' = medarbejderpris, 'external' = gæstepris for gæster, som en medarbejder tager med.
import { query, withTransaction } from '../../db/index.js';
import { errors } from '../../middleware/errors.js';

export async function priceFor(productId, guestType, at = new Date(), client = null) {
  const runner = client ?? { query };
  const { rows } = await runner.query(
    `SELECT amount_ore FROM prices
     WHERE product_id = $1 AND guest_type = $2 AND valid_from <= $3 AND (valid_to IS NULL OR valid_to > $3)`,
    [productId, guestType, at],
  );
  if (!rows[0]) throw errors.conflict('NO_PRICE', 'Varen har ingen gældende pris. Kontakt kantinen.');
  return rows[0].amount_ore;
}

export async function getProduct(productId, client = null) {
  const runner = client ?? { query };
  const { rows } = await runner.query(`SELECT * FROM products WHERE id = $1`, [productId]);
  return rows[0] ?? null;
}

/** Aktive produkter med pris for gæstetypen (GET /api/products). */
export async function listProducts({ kind, guestType, at = new Date() }) {
  const { rows } = await query(
    `SELECT p.id, p.kind, p.name, p.description, pr.amount_ore
     FROM products p
     JOIN prices pr ON pr.product_id = p.id AND pr.guest_type = $2 AND pr.valid_from <= $3 AND (pr.valid_to IS NULL OR pr.valid_to > $3)
     WHERE p.active AND ($1::text IS NULL OR p.kind = $1)
     ORDER BY p.kind, p.name`,
    [kind ?? null, guestType, at],
  );
  return rows.map((r) => ({ id: r.id, kind: r.kind, name: r.name, description: r.description, priceOre: r.amount_ore }));
}

const toPriceDto = (r) => ({
  id: r.id,
  productId: r.product_id,
  guestType: r.guest_type,
  amountOre: r.amount_ore,
  validFrom: r.valid_from,
  validTo: r.valid_to,
});

export async function listProductsAdmin() {
  const { rows: products } = await query(`SELECT * FROM products ORDER BY kind, name`);
  const { rows: prices } = await query(`SELECT * FROM prices ORDER BY valid_from DESC`);
  const now = new Date();
  return products.map((p) => {
    const ps = prices.filter((x) => x.product_id === p.id);
    const current = ps.find(
      (x) => x.guest_type === 'internal' && new Date(x.valid_from) <= now && (!x.valid_to || new Date(x.valid_to) > now),
    );
    return {
      id: p.id,
      kind: p.kind,
      name: p.name,
      description: p.description,
      active: p.active,
      priceOre: current?.amount_ore ?? null,
      prices: ps.map(toPriceDto),
    };
  });
}

export async function createProduct({ kind, name, description = '', active = true }) {
  try {
    const { rows } = await query(`INSERT INTO products (kind, name, description, active) VALUES ($1, $2, $3, $4) RETURNING *`, [
      kind,
      name,
      description,
      active,
    ]);
    return { ...rows[0], priceOre: null, prices: [] };
  } catch (err) {
    if (err.code === '23514') throw errors.badRequest('Produkttypen er ikke tilladt.');
    throw err;
  }
}

export async function updateProduct(id, { kind, name, description, active }) {
  const { rows } = await query(
    `UPDATE products SET kind = COALESCE($2, kind), name = COALESCE($3, name), description = COALESCE($4, description), active = COALESCE($5, active)
     WHERE id = $1 RETURNING *`,
    [id, kind ?? null, name ?? null, description ?? null, active ?? null],
  );
  if (!rows[0]) throw errors.notFound('Produktet findes ikke.');
  return (await listProductsAdmin()).find((p) => p.id === id);
}

/** Ny pris afslutter den gældende pris i samme transaktion; betalte beløb ændres aldrig (FR-021). */
export async function createPrice({ productId, guestType, amountOre, validFrom }) {
  return withTransaction(async (client) => {
    const product = await getProduct(productId, client);
    if (!product) throw errors.notFound('Produktet findes ikke.');
    const from = validFrom ? new Date(validFrom) : new Date();
    await client.query(`SELECT 1 FROM prices WHERE product_id = $1 AND guest_type = $2 FOR UPDATE`, [productId, guestType]);
    // Fremtidige priser efter den nye startdato erstattes; den gældende afsluttes.
    await client.query(`DELETE FROM prices WHERE product_id = $1 AND guest_type = $2 AND valid_from >= $3`, [productId, guestType, from]);
    await client.query(
      `UPDATE prices SET valid_to = $3 WHERE product_id = $1 AND guest_type = $2 AND valid_from < $3 AND (valid_to IS NULL OR valid_to > $3)`,
      [productId, guestType, from],
    );
    const { rows } = await client.query(
      `INSERT INTO prices (product_id, guest_type, amount_ore, valid_from) VALUES ($1, $2, $3, $4) RETURNING *`,
      [productId, guestType, amountOre, from],
    );
    return toPriceDto(rows[0]);
  });
}
