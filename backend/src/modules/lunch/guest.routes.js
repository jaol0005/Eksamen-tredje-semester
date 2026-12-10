// Gæstens frokost-endpoints (FR-003, FR-004, FR-007, FR-011, FR-012, FR-014, FR-029, C8).
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../http/validate.js';

const purchaseParams = z.object({ purchaseId: z.uuid() }).strict();

const createBody = z
  .object({
    salesPointId: z.uuid(),
    productId: z.uuid(),
    method: z.enum(['card', 'mobilepay', 'apple_pay']),
  })
  .strict();

// Headere er ikke strikse (browseren sender mange), men Idempotency-Key skal være et uuid.
const idempotencyHeaders = z.object({ 'idempotency-key': z.uuid() });

/**
 * @param {{
 *   lunch: ReturnType<typeof import('./lunch.service.js').createLunchService>,
 *   auth: ReturnType<typeof import('../../http/auth.js').createAuth>,
 * }} deps
 */
export function createLunchRoutes({ lunch, auth }) {
  const router = Router();
  const guest = auth.requireRole('guest');
  const ctx = (req) => ({ requestId: req.id });

  router.get(
    '/lunch/menu',
    guest,
    validate({ query: z.object({ hubId: z.uuid().optional() }).strict() }),
    async (req, res) => {
      res.json(await lunch.getMenu(req.user, req.validated.query.hubId));
    },
  );

  router.post(
    '/lunch/purchases',
    guest,
    validate({ headers: idempotencyHeaders, body: createBody }),
    async (req, res) => {
      const { created, started } = await lunch.createPurchase(
        req.user,
        req.body,
        req.validated.headers['idempotency-key'],
        ctx(req),
      );
      res.status(created ? 201 : 200).json(started);
    },
  );

  router.get(
    '/lunch/purchases/mine',
    guest,
    validate({
      query: z.object({ limit: z.coerce.number().int().min(1).max(100).default(30) }).strict(),
    }),
    async (req, res) => {
      res.json(await lunch.listMine(req.user, req.validated.query.limit));
    },
  );

  router.get(
    '/lunch/purchases/:purchaseId',
    guest,
    validate({ params: purchaseParams }),
    async (req, res) => {
      res.json(await lunch.getPurchase(req.user, req.validated.params.purchaseId));
    },
  );

  // Klienten kan kun bede om en verificering hos gatewayen; en eventuel body ignoreres (C2).
  router.post(
    '/lunch/purchases/:purchaseId/verify',
    guest,
    validate({ params: purchaseParams }),
    async (req, res) => {
      res.json(
        await lunch.verifyPurchase(req.user, req.validated.params.purchaseId, 'return', ctx(req)),
      );
    },
  );

  // Betalingsskærmen: kun bekræftet i dag (409 NOT_CONFIRMED / 410 RECEIPT_EXPIRED; FR-018, FR-021).
  router.get(
    '/lunch/purchases/:purchaseId/receipt',
    guest,
    validate({ params: purchaseParams }),
    async (req, res) => {
      res.json(await lunch.getReceipt(req.user, req.validated.params.purchaseId));
    },
  );

  router.get(
    '/lunch/purchases/:purchaseId/checkout',
    guest,
    validate({ params: purchaseParams }),
    async (req, res) => {
      res.json(await lunch.getCheckout(req.user, req.validated.params.purchaseId, ctx(req)));
    },
  );

  router.post(
    '/lunch/purchases/:purchaseId/cancel',
    guest,
    validate({ params: purchaseParams }),
    async (req, res) => {
      res.json(await lunch.cancelPurchase(req.user, req.validated.params.purchaseId, ctx(req)));
    },
  );

  return router;
}
