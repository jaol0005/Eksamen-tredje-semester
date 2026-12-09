// GET /api/hubs og GET /api/sales-points (FR-002).
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../http/validate.js';

/**
 * @param {{ locations: ReturnType<typeof import('./location.service.js').createLocationService>, auth: ReturnType<typeof import('../../http/auth.js').createAuth> }} deps
 */
export function createLocationRoutes({ locations, auth }) {
  const router = Router();

  // Offentlig, så registreringen kan vise HUB'erne.
  router.get('/hubs', async (_req, res) => {
    res.json(await locations.listActiveHubs());
  });

  router.get(
    '/sales-points',
    auth.authenticate,
    validate({ query: z.object({ hubId: z.uuid().optional() }).strict() }),
    async (req, res) => {
      res.json(await locations.listActiveSalesPoints(req.validated.query.hubId));
    },
  );

  return router;
}
