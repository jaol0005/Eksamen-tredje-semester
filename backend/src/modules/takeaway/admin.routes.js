// Admins takeaway-endpoints (FR-025, FR-026, FR-032). Kun rollen admin. Retter og priser
// vedligeholdes med fase 1's /admin/products og /admin/prices.
import { Router } from 'express';
import { validate } from '../../http/validate.js';
import {
  closedDateBody,
  closedDateParams,
  offeringsBody,
  salesPointParams,
  settingsBody,
} from './schemas.js';

/**
 * @param {{
 *   admin: ReturnType<typeof import('./admin.service.js').createTakeawayAdminService>,
 *   auth: ReturnType<typeof import('../../http/auth.js').createAuth>,
 * }} deps
 */
export function createTakeawayAdminRoutes({ admin, auth }) {
  const router = Router();
  const adminOnly = auth.requireRole('admin');
  const base = '/admin/takeaway/sales-points';
  const spId = (req) => req.validated.params.salesPointId;

  router.get(base, adminOnly, async (_req, res) => {
    res.json(await admin.listSalesPoints());
  });

  router.put(
    `${base}/:salesPointId/settings`,
    adminOnly,
    validate({ params: salesPointParams, body: settingsBody }),
    async (req, res) => {
      res.json(await admin.putSettings(spId(req), req.body));
    },
  );

  router.put(
    `${base}/:salesPointId/offerings`,
    adminOnly,
    validate({ params: salesPointParams, body: offeringsBody }),
    async (req, res) => {
      res.json(await admin.putOfferings(spId(req), req.body.productIds));
    },
  );

  router.post(
    `${base}/:salesPointId/closed-dates`,
    adminOnly,
    validate({ params: salesPointParams, body: closedDateBody }),
    async (req, res) => {
      res.json(await admin.addClosedDate(spId(req), req.body.date, req.body.note));
    },
  );

  router.delete(
    `${base}/:salesPointId/closed-dates/:date`,
    adminOnly,
    validate({ params: closedDateParams }),
    async (req, res) => {
      res.json(await admin.removeClosedDate(spId(req), req.validated.params.date));
    },
  );

  return router;
}
