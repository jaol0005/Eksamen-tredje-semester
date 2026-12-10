// Admin: produkter og priser (FR-008, FR-026). En ny pris lukker den gældende pris og gælder fra
// nu, i én transaktion. Beløbet på oprettede og bekræftede betalinger ændres aldrig, fordi
// payments.amount_ore er låst ved oprettelsen (FR-008).
import { Router } from 'express';
import { z } from 'zod';
import { NotFoundError, ValidationError } from '../../http/errors.js';
import { validate } from '../../http/validate.js';
import { PRODUCT_KINDS } from './catalog.service.js';

const guestType = z.enum(['internal', 'external']);
const atLeastOne = (b) => Object.keys(b).length > 0;

const productCreate = z
  .object({
    kind: z.enum(PRODUCT_KINDS),
    name: z.string().trim().min(1).max(100),
    description: z.string().max(500).optional(),
  })
  .strict();
const productUpdate = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    description: z.string().max(500).optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine(atLeastOne, { message: 'Angiv mindst ét felt at ændre.' });
const priceCreate = z
  .object({
    productId: z.uuid(),
    guestType,
    amountOre: z.number().int().min(1).max(1_000_000),
  })
  .strict();

export function toPrice(row) {
  return {
    id: row.id,
    productId: row.product_id,
    guestType: row.guest_type,
    amountOre: row.amount_ore,
    validFrom: row.valid_from.toISOString(),
    validTo: row.valid_to ? row.valid_to.toISOString() : null,
  };
}

const PRICE_SELECT = `SELECT id, product_id, guest_type, amount_ore, valid_from, valid_to FROM prices`;

/**
 * @param {{
 *   db: ReturnType<typeof import('../../db/index.js').createDb>,
 *   auth: ReturnType<typeof import('../../http/auth.js').createAuth>,
 *   clock: { now(): Date },
 * }} deps
 */
export function createCatalogAdminRoutes({ db, auth, clock }) {
  const router = Router();
  const admin = auth.requireRole('admin');

  async function productsWithPrices(where = 'true', params = []) {
    const products = await db.query(
      `SELECT id, kind, name, description, active FROM products WHERE ${where} ORDER BY kind, name`,
      params,
    );
    const prices = await db.query(
      `${PRICE_SELECT} WHERE product_id = ANY($1) ORDER BY guest_type, valid_from DESC`,
      [products.rows.map((p) => p.id)],
    );
    return products.rows.map((p) => ({
      id: p.id,
      kind: p.kind,
      name: p.name,
      ...(p.description ? { description: p.description } : {}),
      active: p.active,
      prices: prices.rows.filter((pr) => pr.product_id === p.id).map(toPrice),
    }));
  }

  router.get('/admin/products', admin, async (_req, res) => {
    res.json(await productsWithPrices());
  });

  router.post('/admin/products', admin, validate({ body: productCreate }), async (req, res) => {
    const { rows } = await db.query(
      `INSERT INTO products (kind, name, description) VALUES ($1, $2, $3) RETURNING id`,
      [req.body.kind, req.body.name, req.body.description ?? null],
    );
    res.status(201).json((await productsWithPrices('id = $1', [rows[0].id]))[0]);
  });

  router.patch(
    '/admin/products/:productId',
    admin,
    validate({ params: z.object({ productId: z.uuid() }).strict(), body: productUpdate }),
    async (req, res) => {
      const id = req.validated.params.productId;
      const { rowCount } = await db.query(
        `UPDATE products
            SET name = COALESCE($2, name), description = COALESCE($3, description),
                active = COALESCE($4, active)
          WHERE id = $1`,
        [id, req.body.name ?? null, req.body.description ?? null, req.body.active ?? null],
      );
      if (!rowCount) throw new NotFoundError('Produktet findes ikke.');
      res.json((await productsWithPrices('id = $1', [id]))[0]);
    },
  );

  router.get(
    '/admin/prices',
    admin,
    validate({ query: z.object({ productId: z.uuid() }).strict() }),
    async (req, res) => {
      const { rows } = await db.query(
        `${PRICE_SELECT} WHERE product_id = $1 ORDER BY guest_type, valid_from DESC`,
        [req.validated.query.productId],
      );
      res.json(rows.map(toPrice));
    },
  );

  router.post('/admin/prices', admin, validate({ body: priceCreate }), async (req, res) => {
    const { productId, guestType: type, amountOre } = req.body;
    const now = clock.now();
    try {
      const row = await db.withTransaction(async (tx) => {
        const product = await tx.query(`SELECT 1 FROM products WHERE id = $1`, [productId]);
        if (!product.rows[0]) throw new NotFoundError('Produktet findes ikke.');
        // Lås produktets priser, så to samtidige prisændringer ikke overlapper.
        await tx.query(`SELECT pg_advisory_xact_lock(hashtext('price:' || $1::text))`, [productId]);
        await tx.query(
          `UPDATE prices SET valid_to = $3
            WHERE product_id = $1 AND guest_type = $2
              AND valid_from <= $3 AND (valid_to IS NULL OR valid_to > $3)`,
          [productId, type, now],
        );
        const { rows } = await tx.query(
          `INSERT INTO prices (product_id, guest_type, amount_ore, valid_from)
           VALUES ($1, $2, $3, $4)
           RETURNING id, product_id, guest_type, amount_ore, valid_from, valid_to`,
          [productId, type, amountOre, now],
        );
        return rows[0];
      });
      res.status(201).json(toPrice(row));
    } catch (err) {
      // En planlagt pris overlapper perioden fra nu (EXCLUDE-constraint).
      if (err.code === '23P01') {
        throw new ValidationError(
          'Prisen overlapper en anden prisperiode for samme gæstetype. Tjek prishistorikken.',
          [{ field: 'guestType', message: 'Der findes allerede en planlagt pris efter i dag.' }],
        );
      }
      throw err;
    }
  });

  return router;
}
