// Køkkenets endpoints (FR-019–FR-024, FR-032, R8). Kun rollen staff.
import { Router } from 'express';
import { validate } from '../../http/validate.js';
import { dateQuery, orderParams, overviewQuery, soldOutParams } from './schemas.js';

/**
 * @param {{
 *   staff: ReturnType<typeof import('./staff.service.js').createTakeawayStaffService>,
 *   auth: ReturnType<typeof import('../../http/auth.js').createAuth>,
 * }} deps
 */
export function createTakeawayStaffRoutes({ staff, auth }) {
  const router = Router();
  const staffOnly = auth.requireRole('staff');

  router.get(
    '/staff/takeaway/overview',
    staffOnly,
    validate({ query: overviewQuery }),
    async (req, res) => {
      const { hubId, date } = req.validated.query;
      res.set('Cache-Control', 'no-store');
      res.json(await staff.getOverview(hubId, date));
    },
  );

  for (const [action, fn] of [
    ['ready', 'markReady'],
    ['collect', 'markCollected'],
    ['undo', 'undoLast'],
  ]) {
    router.post(
      `/staff/takeaway/orders/:orderId/${action}`,
      staffOnly,
      validate({ params: orderParams }),
      async (req, res) => {
        res.json(await staff[fn](req.user, req.validated.params.orderId));
      },
    );
  }

  const soldOutPath = '/staff/takeaway/sales-points/:salesPointId/sold-out/:productId';
  router.put(
    soldOutPath,
    staffOnly,
    validate({ params: soldOutParams, query: dateQuery }),
    async (req, res) => {
      const { salesPointId, productId } = req.validated.params;
      await staff.markSoldOut(req.user, salesPointId, productId, req.validated.query.date);
      res.status(204).end();
    },
  );
  router.delete(
    soldOutPath,
    staffOnly,
    validate({ params: soldOutParams, query: dateQuery }),
    async (req, res) => {
      const { salesPointId, productId } = req.validated.params;
      await staff.unmarkSoldOut(salesPointId, productId, req.validated.query.date);
      res.status(204).end();
    },
  );

  return router;
}
