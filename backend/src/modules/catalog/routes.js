import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { getUser } from '../users/users.service.js';
import * as svc from './catalog.service.js';

const kind = z.enum(['lunch', 'takeaway']);
const productInput = z
  .object({ kind, name: z.string().trim().min(1).max(100), description: z.string().max(500), active: z.boolean() })
  .strict();

export function catalogRoutes() {
  const r = Router();
  r.get('/products', authenticate, validate({ query: z.object({ kind: kind.optional() }).strict() }), async (req, res) => {
    const user = await getUser(req.user.id);
    res.json(await svc.listProducts({ kind: req.valid.query.kind, guestType: user.confirmed_guest_type }));
  });
  return r;
}

export function catalogAdminRoutes() {
  const r = Router();
  r.get('/admin/products', async (req, res) => res.json(await svc.listProductsAdmin()));
  r.post('/admin/products', validate({ body: productInput.partial({ description: true, active: true }) }), async (req, res) =>
    res.status(201).json(await svc.createProduct(req.valid.body)),
  );
  r.patch(
    '/admin/products/:productId',
    validate({ params: z.object({ productId: z.uuid() }).strict(), body: productInput.partial() }),
    async (req, res) => res.json(await svc.updateProduct(req.valid.params.productId, req.valid.body)),
  );
  r.post(
    '/admin/prices',
    validate({
      body: z
        .object({
          productId: z.uuid(),
          guestType: z.enum(['internal', 'external']),
          amountOre: z.number().int().min(1).max(10_000_000),
          validFrom: z.iso.datetime({ offset: true }).optional(),
        })
        .strict(),
    }),
    async (req, res) => res.status(201).json(await svc.createPrice(req.valid.body)),
  );
  return r;
}
