// Produkter og priser (FR-006–FR-008, R8). Prisen findes altid på serveren ud fra den
// bekræftede gæstetype og tidspunktet.
import { ConflictError, NotFoundError } from '../../http/errors.js';

export const PRODUCT_KINDS = ['lunch', 'takeaway'];

/**
 * @param {{ db: ReturnType<typeof import('../../db/index.js').createDb>, clock: { now(): Date } }} deps
 */
export function createCatalogService({ db, clock }) {
  /**
   * Prisen i øre for produktet og gæstetypen på tidspunktet, eller null, hvis der ingen er.
   * @param {string} productId
   * @param {'internal' | 'external'} guestType
   * @param {Date} [at]
   * @param {{ query: Function }} [tx] kør i en transaktion
   */
  async function priceFor(productId, guestType, at = clock.now(), tx = db) {
    const { rows } = await tx.query(
      `SELECT amount_ore FROM prices
        WHERE product_id = $1 AND guest_type = $2
          AND valid_from <= $3 AND (valid_to IS NULL OR valid_to > $3)`,
      [productId, guestType, at],
    );
    return rows[0]?.amount_ore ?? null;
  }

  /** Aktive produkter med den gældende pris for gæstetypen. Produkter uden pris udelades. */
  async function listProductsWithPrice(guestType, { kind } = {}) {
    const at = clock.now();
    const { rows } = await db.query(
      `SELECT p.id, p.kind, p.name, p.description, pr.amount_ore
         FROM products p
         JOIN prices pr ON pr.product_id = p.id AND pr.guest_type = $1
                       AND pr.valid_from <= $2 AND (pr.valid_to IS NULL OR pr.valid_to > $2)
        WHERE p.active AND ($3::text IS NULL OR p.kind = $3)
        ORDER BY p.kind, p.name`,
      [guestType, at, kind ?? null],
    );
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      name: r.name,
      ...(r.description ? { description: r.description } : {}),
      priceOre: r.amount_ore,
    }));
  }

  async function getProduct(id) {
    const { rows } = await db.query(
      `SELECT id, kind, name, description, active FROM products WHERE id = $1`,
      [id],
    );
    return rows[0] ?? null;
  }

  /** Produktet, hvis det er aktivt og af den rigtige slags. 404 eller 409 INACTIVE. */
  async function getActiveProduct(id, kind) {
    const product = await getProduct(id);
    if (!product || (kind && product.kind !== kind)) {
      throw new NotFoundError('Produktet findes ikke. Gå tilbage, og vælg igen.');
    }
    if (!product.active) {
      throw new ConflictError('INACTIVE', 'Produktet kan ikke købes lige nu. Vælg et andet.');
    }
    return product;
  }

  return { priceFor, listProductsWithPrice, getProduct, getActiveProduct };
}
