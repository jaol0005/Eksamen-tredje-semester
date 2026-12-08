// Køkkenets oversigt (fase 2 T046, T052; FR-017–FR-022). Personale ser kun egne salgssteder.
import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';

const listQuery = z.object({ outletId: z.uuid(), date: z.iso.date() }).strict();
const orderParams = z.object({ orderId: z.uuid() }).strict();

export function takeawayStaffRoutes(svc) {
  const r = Router();
  const staff = [authenticate, requireRole('staff', 'admin')];

  r.get('/staff/takeaway/outlets', ...staff, async (req, res) => res.json(await svc.staffOutlets(req.user)));

  r.get('/staff/takeaway/orders', ...staff, validate({ query: listQuery }), async (req, res) => {
    const orders = await svc.listForStaff(req.user, req.valid.query.outletId, req.valid.query.date);
    // ETag gør de hyppige opslag (hvert 10. s) små, når intet er ændret (research.md R5).
    const etag = `"${crypto.createHash('sha1').update(JSON.stringify(orders)).digest('base64url')}"`;
    res.set('ETag', etag).set('Cache-Control', 'no-cache');
    if (req.get('if-none-match') === etag) return res.status(304).end();
    return res.json(orders);
  });

  r.get('/staff/takeaway/production', ...staff, validate({ query: listQuery }), async (req, res) =>
    res.json(await svc.production(req.user, req.valid.query.outletId, req.valid.query.date)),
  );

  r.post('/staff/takeaway/orders/:orderId/ready', ...staff, validate({ params: orderParams }), async (req, res) =>
    res.json(await svc.setStatus(req.user, req.valid.params.orderId, 'ready')),
  );

  r.post('/staff/takeaway/orders/:orderId/handed-out', ...staff, validate({ params: orderParams }), async (req, res) =>
    res.json(await svc.setStatus(req.user, req.valid.params.orderId, 'handed_out')),
  );

  return r;
}
