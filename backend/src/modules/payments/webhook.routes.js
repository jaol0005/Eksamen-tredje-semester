// Webhook fra Nets (T019). Indholdet bruges kun som signal: status hentes altid hos Nets med
// PaymentService.verify() (C2). Authorization-headeren skal svare til NETS_WEBHOOK_AUTH.
import crypto from 'node:crypto';
import { Router } from 'express';
import { query } from '../../db/index.js';
import { errors } from '../../middleware/errors.js';
import { logger } from '../../lib/logger.js';

function safeEqual(a, b) {
  const ab = Buffer.from(a ?? '');
  const bb = Buffer.from(b ?? '');
  return ab.length === bb.length && ab.length > 0 && crypto.timingSafeEqual(ab, bb);
}

export function webhookRoutes({ paymentService, webhookAuth }) {
  const r = Router();
  r.post('/payments/webhooks/nets', async (req, res) => {
    if (!safeEqual(req.get('authorization'), webhookAuth)) throw errors.unauthorized('Ugyldig webhook-godkendelse.');
    const gatewayPaymentId = req.body?.data?.paymentId ?? req.body?.paymentId;
    if (typeof gatewayPaymentId === 'string') {
      const { rows } = await query(`SELECT id FROM payments WHERE gateway_payment_id = $1`, [gatewayPaymentId]);
      if (rows[0]) {
        try {
          await paymentService.verify(rows[0].id);
        } catch (err) {
          // Nets prøver igen ved fejl; vi svarer 200 og lader næste verify gøre arbejdet færdigt.
          logger.error({ paymentId: rows[0].id, err: { message: err.message } }, 'Verificering fra webhook fejlede');
        }
      }
    }
    res.status(200).json({ received: true });
  });
  return r;
}
