// GET /api/products med prisen for brugerens bekræftede gæstetype (FR-006).
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../http/validate.js';
import { PRODUCT_KINDS } from './catalog.service.js';

/**
 * @param {{ catalog: ReturnType<typeof import('./catalog.service.js').createCatalogService>, auth: ReturnType<typeof import('../../http/auth.js').createAuth> }} deps
 */
export function createCatalogRoutes({ catalog, auth }) {
  const router = Router();

  router.get(
    '/products',
    auth.authenticate,
    validate({ query: z.object({ kind: z.enum(PRODUCT_KINDS).optional() }).strict() }),
    async (req, res) => {
      res.json(
        await catalog.listProductsWithPrice(req.user.confirmed_guest_type, req.validated.query),
      );
    },
  );

  return router;
}
