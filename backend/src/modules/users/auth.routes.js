// POST /api/auth/register og POST /api/auth/login (FR-001, FR-002).
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../http/validate.js';

const registerSchema = z
  .object({
    email: z.email().max(254),
    password: z.string().min(8).max(200),
    name: z.string().trim().min(1).max(100),
    defaultHubId: z.uuid(),
  })
  .strict();

const loginSchema = z
  .object({
    email: z.email().max(254),
    password: z.string().min(1).max(200),
  })
  .strict();

/**
 * @param {{ users: ReturnType<typeof import('./user.service.js').createUserService> }} deps
 */
export function createAuthRoutes({ users }) {
  const router = Router();

  router.post('/auth/register', validate({ body: registerSchema }), async (req, res) => {
    res.status(201).json(await users.register(req.body));
  });

  router.post('/auth/login', validate({ body: loginSchema }), async (req, res) => {
    res.json(await users.login(req.body));
  });

  return router;
}
