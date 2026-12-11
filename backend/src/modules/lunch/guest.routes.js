// Frokost for medarbejderen (fase 1 T031, T040; FR-005–FR-008, FR-013, FR-016, FR-030).
// guestCount: eksterne gæster, som medarbejderen betaler for (feedback 11/12).
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { MAX_GUESTS } from './lunch.service.js';

const purchaseBody = z
  .object({
    outletId: z.uuid(),
    productId: z.uuid(),
    method: z.enum(['card', 'apple_pay', 'mobilepay']),
    guestCount: z.number().int().min(0).max(MAX_GUESTS).default(0),
  })
  .strict();
const params = z.object({ purchaseId: z.uuid() }).strict();

export function lunchGuestRoutes(svc) {
  const r = Router();
  const guest = [authenticate, requireRole('guest')];

  r.get('/lunch/menu', ...guest, validate({ query: z.object({ outletId: z.uuid() }).strict() }), async (req, res) =>
    res.json(await svc.getMenu(req.user.id, req.valid.query.outletId)),
  );
  r.post('/lunch/purchases', ...guest, validate({ body: purchaseBody }), async (req, res) => {
    const { reused, body } = await svc.createPurchase(req.user.id, req.valid.body);
    res.status(reused ? 200 : 201).json(body);
  });
  r.get('/lunch/purchases/mine', ...guest, async (req, res) => res.json(await svc.listMine(req.user.id)));
  r.get('/lunch/purchases/:purchaseId', ...guest, validate({ params }), async (req, res) =>
    res.json(await svc.getPurchase(req.user.id, req.valid.params.purchaseId)),
  );
  r.post('/lunch/purchases/:purchaseId/verify', ...guest, validate({ params }), async (req, res) =>
    res.json(await svc.verifyPurchase(req.user.id, req.valid.params.purchaseId)),
  );
  r.get('/lunch/purchases/:purchaseId/receipt', ...guest, validate({ params }), async (req, res) =>
    res.json(await svc.getReceipt(req.user.id, req.valid.params.purchaseId)),
  );
  return r;
}
