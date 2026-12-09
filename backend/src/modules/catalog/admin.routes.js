import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../../db/index.js';
import { conflict, notFound } from '../../lib/errors.js';
import { authenticate, requireMutationProtection, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';

const router = Router();
const productInput = z.object({ kind: z.enum(['lunch']), name: z.string().trim().min(1).max(120), description: z.string().max(500).default(''), active: z.boolean().default(true) }).strict();
const priceInput = z.object({ productId: z.string().uuid(), guestType: z.enum(['internal','external']), amountOre: z.number().int().positive(), validFrom: z.string().datetime().optional() }).strict();

router.get('/admin/products', authenticate, requireRole('admin'), async (_request,response) => {
  const { rows } = await pool.query(`SELECT p.id,p.kind,p.name,p.description,p.active,
      COALESCE(json_agg(json_build_object('id',pr.id,'productId',pr.product_id,'guestType',pr.guest_type,'amountOre',pr.amount_ore,'validFrom',pr.valid_from,'validTo',pr.valid_to)) FILTER (WHERE pr.id IS NOT NULL),'[]') AS prices
    FROM products p LEFT JOIN prices pr ON pr.product_id=p.id GROUP BY p.id ORDER BY p.name`);
  return response.json(rows);
});

router.post('/admin/products', authenticate, requireMutationProtection, requireRole('admin'), validate(productInput), async (request,response) => {
  const { rows } = await pool.query('INSERT INTO products(kind,name,description,active) VALUES($1,$2,$3,$4) RETURNING id,kind,name,description,active', [request.body.kind,request.body.name,request.body.description,request.body.active]);
  return response.status(201).json(rows[0]);
});
router.patch('/admin/products/:productId', authenticate, requireMutationProtection, requireRole('admin'), validate(z.object({ productId:z.string().uuid() }).strict(),'params'), validate(productInput.partial()), async (request,response) => {
  const b = request.body;
  const { rows } = await pool.query(`UPDATE products SET kind=COALESCE($2,kind),name=COALESCE($3,name),description=COALESCE($4,description),active=COALESCE($5,active)
    WHERE id=$1 RETURNING id,kind,name,description,active`, [request.params.productId,b.kind ?? null,b.name ?? null,b.description ?? null,b.active ?? null]);
  if (!rows[0]) throw notFound();
  return response.json(rows[0]);
});
router.post('/admin/prices', authenticate, requireMutationProtection, requireRole('admin'), validate(priceInput), async (request,response) => {
  const { productId,guestType,amountOre } = request.body;
  const validFrom = request.body.validFrom ?? new Date().toISOString();
  try {
    const price = await withTransaction(async (client) => {
      const current = await client.query(`SELECT id,valid_from FROM prices WHERE product_id=$1 AND guest_type=$2 AND valid_to IS NULL FOR UPDATE`, [productId,guestType]);
      if (current.rows[0] && new Date(validFrom) <= new Date(current.rows[0].valid_from)) throw conflict('Den nye pris skal gælde efter den nuværende pris.');
      await client.query('UPDATE prices SET valid_to=$3 WHERE product_id=$1 AND guest_type=$2 AND valid_to IS NULL', [productId,guestType,validFrom]);
      const { rows } = await client.query(`INSERT INTO prices(product_id,guest_type,amount_ore,valid_from) VALUES($1,$2,$3,$4)
        RETURNING id,product_id AS "productId",guest_type AS "guestType",amount_ore AS "amountOre",valid_from AS "validFrom",valid_to AS "validTo"`, [productId,guestType,amountOre,validFrom]);
      return rows[0];
    });
    return response.status(201).json(price);
  } catch (error) {
    if (error.code === '23503') throw notFound();
    if (error.code === '23P01') throw conflict('Prisperioden overlapper en anden prisperiode.');
    throw error;
  }
});

export default router;
