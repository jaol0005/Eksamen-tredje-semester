// Egen profil og arbejdsmail (FR-001, FR-002, FR-005, FR-005a).
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../http/validate.js';
import { toUser } from './user.service.js';

const guestType = z.enum(['internal', 'external']);

// Strikst: confirmedGuestType, role og andre felter giver 400 (FR-005, FR-007).
const patchBody = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    defaultHubId: z.uuid().optional(),
    declaredGuestType: guestType.optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: 'Angiv mindst ét felt at ændre.' });

const workEmailBody = z.object({ workEmail: z.email().max(254) }).strict();
const verifyBody = z.object({ token: z.string().min(20).max(200) }).strict();

/**
 * @param {{
 *   auth: ReturnType<typeof import('../../http/auth.js').createAuth>,
 *   users: ReturnType<typeof import('./user.service.js').createUserService>,
 *   workEmail: ReturnType<typeof import('./work-email.service.js').createWorkEmailService>,
 * }} deps
 */
export function createMeRoutes({ auth, users, workEmail }) {
  const router = Router();
  const guest = auth.requireRole('guest');

  router.get('/me', auth.authenticate, (req, res) => {
    res.json(toUser(req.user));
  });

  router.patch('/me', auth.authenticate, validate({ body: patchBody }), async (req, res) => {
    res.json(await users.updateProfile(req.user.id, req.body));
  });

  router.put('/me/work-email', guest, validate({ body: workEmailBody }), async (req, res) => {
    res
      .status(202)
      .json(await workEmail.setWorkEmail(req.user.id, req.body.workEmail, { requestId: req.id }));
  });

  router.delete('/me/work-email', guest, async (req, res) => {
    res.json(await workEmail.removeWorkEmail(req.user.id));
  });

  router.post('/me/work-email/verify', guest, validate({ body: verifyBody }), async (req, res) => {
    res.json(await workEmail.verify(req.user.id, req.body.token));
  });

  return router;
}
