import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate, idParams } from '../../middleware/validate.js';
import * as svc from './locations.service.js';

const hubInput = z
  .object({ code: z.string().trim().min(1).max(20), name: z.string().trim().min(1).max(100), active: z.boolean() })
  .strict();
const outletInput = z.object({ hubId: z.uuid(), name: z.string().trim().min(1).max(100), active: z.boolean() }).strict();

export function locationRoutes() {
  const r = Router();
  r.get('/hubs', async (req, res) => res.json(await svc.listHubs()));
  r.get('/outlets', authenticate, validate({ query: z.object({ hubId: z.uuid().optional() }).strict() }), async (req, res) =>
    res.json(await svc.listOutlets(req.valid.query)),
  );
  return r;
}

export function locationAdminRoutes() {
  const r = Router();
  r.get('/admin/hubs', async (req, res) => res.json(await svc.listHubs({ includeInactive: true })));
  r.post('/admin/hubs', validate({ body: hubInput.partial({ active: true }) }), async (req, res) =>
    res.status(201).json(await svc.createHub(req.valid.body)),
  );
  r.patch('/admin/hubs/:id', validate({ params: idParams, body: hubInput.partial() }), async (req, res) =>
    res.json(await svc.updateHub(req.valid.params.id, req.valid.body)),
  );
  r.post('/admin/outlets', validate({ body: outletInput.partial({ active: true }) }), async (req, res) =>
    res.status(201).json(await svc.createOutlet(req.valid.body)),
  );
  r.patch('/admin/outlets/:id', validate({ params: idParams, body: outletInput.partial() }), async (req, res) =>
    res.json(await svc.updateOutlet(req.valid.params.id, req.valid.body)),
  );
  return r;
}

export { authenticate, requireRole };
