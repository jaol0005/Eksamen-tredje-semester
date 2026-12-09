// POST /api/payments/webhooks/nets (FR-011, FR-013, C2). Webhooket bruges kun til at finde
// betalingen; status hentes altid hos Nets via verify(). Svarer 200, også når betalingen er
// ukendt eller allerede afgjort, så Nets ikke bliver ved med at sende.
import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { UnauthenticatedError } from '../../http/errors.js';

function sameSecret(given, expected) {
  const a = Buffer.from(String(given ?? ''));
  const b = Buffer.from(String(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * @param {{
 *   db: ReturnType<typeof import('../../db/index.js').createDb>,
 *   payments: ReturnType<typeof import('./payment.service.js').createPaymentService>,
 *   config: { NETS_WEBHOOK_AUTH: string },
 * }} deps
 */
export function createWebhookRoutes({ db, payments, config }) {
  const router = Router();

  router.post('/payments/webhooks/nets', async (req, res) => {
    if (!sameSecret(req.headers.authorization, config.NETS_WEBHOOK_AUTH)) {
      throw new UnauthenticatedError('Webhooket er ikke godkendt.');
    }
    const gatewayPaymentId = req.body?.data?.paymentId;
    if (typeof gatewayPaymentId === 'string' && gatewayPaymentId.length <= 200) {
      const { rows } = await db.query(
        `SELECT id FROM payments WHERE channel = 'nets_test' AND gateway_payment_id = $1`,
        [gatewayPaymentId],
      );
      if (rows[0]) {
        try {
          await payments.verify(rows[0].id, 'webhook', { requestId: req.id });
        } catch (err) {
          // Afstemningsjobbet afgør betalingen senere.
          req.log.warn({ err, paymentId: rows[0].id }, 'Verificering fra webhook fejlede');
        }
      }
    }
    res.status(200).json({ received: true });
  });

  return router;
}
