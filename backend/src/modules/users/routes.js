// Login, profil og standard-HUB (FR-001–FR-003, fase 1 T013, T047, T048).
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, signToken } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as users from './users.service.js';
import { requestVerification, confirmVerification } from './email-verification.js';

const registerBody = z
  .object({
    email: z.email().max(254),
    password: z.string().min(8).max(200),
    name: z.string().trim().min(1).max(100),
    defaultHubId: z.uuid(),
  })
  .strict();

const loginBody = z.object({ email: z.email(), password: z.string().min(1) }).strict();

const patchMeBody = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    defaultHubId: z.uuid().optional(),
    declaredGuestType: z.enum(['internal', 'external']).optional(),
  })
  .strict();

export function userRoutes({ mailSender }) {
  const r = Router();

  r.post('/auth/register', validate({ body: registerBody }), async (req, res) => {
    const user = await users.register(req.valid.body);
    res.status(201).json({ token: signToken(user), user: users.toUserDto(user) });
  });

  r.post('/auth/login', validate({ body: loginBody }), async (req, res) => {
    const user = await users.login(req.valid.body);
    res.json({ token: signToken(user), user: users.toUserDto(user) });
  });

  r.get('/me', authenticate, async (req, res) => {
    res.json(users.toUserDto(await users.getUser(req.user.id)));
  });

  r.patch('/me', authenticate, validate({ body: patchMeBody }), async (req, res) => {
    res.json(users.toUserDto(await users.updateMe(req.user.id, req.valid.body)));
  });

  r.post(
    '/me/guest-type/email-verification',
    authenticate,
    requireRole('guest'),
    validate({ body: z.object({ email: z.email() }).strict() }),
    async (req, res) => {
      await requestVerification({ userId: req.user.id, email: req.valid.body.email, mailSender });
      res.status(202).json({ message: 'Vi har sendt et link til mailadressen. Åbn linket for at bekræfte, at du er intern.' });
    },
  );

  r.post(
    '/me/guest-type/email-verification/confirm',
    authenticate,
    validate({ body: z.object({ token: z.string().min(10).max(200) }).strict() }),
    async (req, res) => {
      const user = await confirmVerification({ userId: req.user.id, token: req.valid.body.token });
      res.json(users.toUserDto(user));
    },
  );

  return r;
}
