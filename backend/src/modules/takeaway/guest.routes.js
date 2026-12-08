// Takeaway for gæsten (fase 2 T034; FR-003–FR-015). Kun rollen guest kan bestille.
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';

const createOrderBody = z
  .object({
    outletId: z.uuid(),
    pickupAt: z.iso.datetime({ offset: true }),
    paymentMethod: z.enum(['card', 'apple_pay', 'mobilepay']),
    lines: z
      .array(z.object({ productId: z.uuid(), quantity: z.number().int().min(1).max(20) }).strict())
      .min(1, 'Vælg mindst én ret.'),
  })
  .strict();

const orderParams = z.object({ orderId: z.uuid() }).strict();
const isoDate = z.iso.date();

export function takeawayGuestRoutes(svc) {
  const r = Router();
  const guest = [authenticate, requireRole('guest')];

  r.get('/takeaway/outlets', authenticate, async (req, res) => res.json(await svc.listOutlets(req.user.id)));

  r.get('/takeaway/menu', authenticate, validate({ query: z.object({ outletId: z.uuid() }).strict() }), async (req, res) =>
    res.json(await svc.getMenu(req.user.id, req.valid.query.outletId)),
  );

  r.get('/takeaway/slots', authenticate, validate({ query: z.object({ outletId: z.uuid(), date: isoDate }).strict() }), async (req, res) =>
    res.json(await svc.getSlots(req.valid.query.outletId, req.valid.query.date)),
  );

  r.post('/takeaway/orders', ...guest, validate({ body: createOrderBody }), async (req, res) =>
    res.status(201).json(await svc.createOrder(req.user.id, req.valid.body)),
  );

  r.get('/takeaway/orders/mine', authenticate, async (req, res) => res.json(await svc.listMine(req.user.id)));

  r.get('/takeaway/orders/:orderId', authenticate, validate({ params: orderParams }), async (req, res) =>
    res.json(await svc.getOrder(req.user.id, req.valid.params.orderId)),
  );

  r.post('/takeaway/orders/:orderId/verify', authenticate, validate({ params: orderParams }), async (req, res) =>
    res.json(await svc.verifyOrder(req.user.id, req.valid.params.orderId)),
  );

  return r;
}
