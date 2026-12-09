// GET /api/me (FR-001, FR-002, FR-005). PATCH og arbejdsmail kommer i US3 (T073–T074).
import { Router } from 'express';
import { toUser } from './user.service.js';

/**
 * @param {{ auth: ReturnType<typeof import('../../http/auth.js').createAuth> }} deps
 */
export function createMeRoutes({ auth }) {
  const router = Router();

  router.get('/me', auth.authenticate, (req, res) => {
    res.json(toUser(req.user));
  });

  return router;
}
