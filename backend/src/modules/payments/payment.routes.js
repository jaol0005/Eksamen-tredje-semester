// Betalinger som fælles ressource for senere faser (C8, FR-029). Ingen skærm i fase 1 bruger
// listen, og den er ikke en rapport (FR-028).
//   GET /api/payments/mine           egne betalinger, nyeste først
//   GET /api/payments/{paymentId}    ejeren eller admin; andre får 404
import { Router } from 'express';
import { z } from 'zod';
import { NotFoundError } from '../../http/errors.js';
import { validate } from '../../http/validate.js';

const PAYMENT_SELECT = `
  SELECT p.*, h.code AS hub_code, sp.name AS sales_point_name, pc.confirmed_at
    FROM payments p
    JOIN sales_points sp ON sp.id = p.sales_point_id
    JOIN hubs h ON h.id = sp.hub_id
    LEFT JOIN payment_confirmations pc ON pc.payment_id = p.id`;

export function toPaymentDto(row) {
  return {
    id: row.id,
    userId: row.user_id,
    hub: row.hub_code,
    salesPoint: row.sales_point_name,
    purpose: row.purpose,
    guestType: row.guest_type,
    method: row.method,
    channel: row.channel,
    amountOre: row.amount_ore,
    status: row.status,
    source: row.source,
    isTest: row.is_test,
    createdAt: row.created_at.toISOString(),
    confirmedAt: row.confirmed_at ? row.confirmed_at.toISOString() : null,
  };
}

/**
 * @param {{
 *   db: ReturnType<typeof import('../../db/index.js').createDb>,
 *   auth: ReturnType<typeof import('../../http/auth.js').createAuth>,
 * }} deps
 */
export function createPaymentRoutes({ db, auth }) {
  const router = Router();

  router.get(
    '/payments/mine',
    auth.authenticate,
    validate({
      query: z.object({ limit: z.coerce.number().int().min(1).max(100).default(30) }).strict(),
    }),
    async (req, res) => {
      const { rows } = await db.query(
        `${PAYMENT_SELECT} WHERE p.user_id = $1 ORDER BY p.created_at DESC LIMIT $2`,
        [req.user.id, req.validated.query.limit],
      );
      res.json(rows.map(toPaymentDto));
    },
  );

  router.get(
    '/payments/:paymentId',
    auth.authenticate,
    validate({ params: z.object({ paymentId: z.uuid() }).strict() }),
    async (req, res) => {
      const { rows } = await db.query(`${PAYMENT_SELECT} WHERE p.id = $1`, [
        req.validated.params.paymentId,
      ]);
      const row = rows[0];
      if (!row || (row.user_id !== req.user.id && req.user.role !== 'admin')) {
        throw new NotFoundError('Betalingen findes ikke.');
      }
      res.json(toPaymentDto(row));
    },
  );

  return router;
}
