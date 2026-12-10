// Gæstens 8 takeaway-endpoints (FR-032, C7, C8). Kun rollen guest; skemaerne er strikse.
import { Router } from 'express';
import { validate } from '../../http/validate.js';
import {
  idempotencyHeaders,
  menuQuery,
  mineQuery,
  orderCreate,
  orderParams,
  pickupOptionsQuery,
} from './schemas.js';

/**
 * @param {{
 *   takeaway: ReturnType<typeof import('./takeaway.service.js').createTakeawayService>,
 *   auth: ReturnType<typeof import('../../http/auth.js').createAuth>,
 * }} deps
 */
export function createTakeawayGuestRoutes({ takeaway, auth }) {
  const router = Router();
  const guest = auth.requireRole('guest');
  const ctx = (req) => ({ requestId: req.id });
  const orderId = (req) => req.validated.params.orderId;

  router.get(
    '/takeaway/pickup-options',
    guest,
    validate({ query: pickupOptionsQuery }),
    async (req, res) => {
      res.json(await takeaway.getPickupOptions(req.user, req.validated.query.hubId));
    },
  );

  router.get('/takeaway/menu', guest, validate({ query: menuQuery }), async (req, res) => {
    const { salesPointId, pickupDate } = req.validated.query;
    res.json(await takeaway.getMenu(req.user, salesPointId, pickupDate));
  });

  router.post(
    '/takeaway/orders',
    guest,
    validate({ headers: idempotencyHeaders, body: orderCreate }),
    async (req, res) => {
      const { created, started } = await takeaway.createOrder(
        req.user,
        req.body,
        req.validated.headers['idempotency-key'],
        ctx(req),
      );
      res.status(created ? 201 : 200).json(started);
    },
  );

  router.get('/takeaway/orders/mine', guest, validate({ query: mineQuery }), async (req, res) => {
    res.json(await takeaway.listMine(req.user, req.validated.query.limit));
  });

  router.get(
    '/takeaway/orders/:orderId',
    guest,
    validate({ params: orderParams }),
    async (req, res) => {
      res.json(await takeaway.getOrder(req.user, orderId(req)));
    },
  );

  // Klienten kan kun bede om en verificering hos gatewayen; en eventuel body ignoreres (C2).
  router.post(
    '/takeaway/orders/:orderId/verify',
    guest,
    validate({ params: orderParams }),
    async (req, res) => {
      res.json(await takeaway.verifyOrder(req.user, orderId(req), 'return', ctx(req)));
    },
  );

  router.get(
    '/takeaway/orders/:orderId/checkout',
    guest,
    validate({ params: orderParams }),
    async (req, res) => {
      res.json(await takeaway.getCheckout(req.user, orderId(req), ctx(req)));
    },
  );

  router.post(
    '/takeaway/orders/:orderId/cancel',
    guest,
    validate({ params: orderParams }),
    async (req, res) => {
      res.json(await takeaway.cancelOrder(req.user, orderId(req), ctx(req)));
    },
  );

  return router;
}
