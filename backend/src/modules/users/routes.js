// Login, profil og standard-HUB (FR-001, FR-002, fase 1 T013, T047). Ingen gæstetyper (feedback 11/12).
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, signToken } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as users from './users.service.js';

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
  })
  .strict();

export function userRoutes() {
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

  return r;
}
