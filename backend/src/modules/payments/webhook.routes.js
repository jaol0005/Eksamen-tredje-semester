import { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { config } from '../../config.js';
import { PaymentService } from './payment.service.js';
import { pool } from '../../db/index.js';
import { logger } from '../../lib/logger.js';

const router = Router();
const paymentService = new PaymentService();
function safeEqual(left, right) {
  const a = Buffer.from(left ?? ''); const b = Buffer.from(right ?? '');
  return a.length === b.length && timingSafeEqual(a, b);
}
router.post('/payments/webhooks/nets', async (request, response) => {
  if (!safeEqual(request.get('authorization'), config.NETS_WEBHOOK_AUTH) || !config.NETS_WEBHOOK_AUTH) {
    return response.status(401).json({ code: 'UNAUTHORIZED', message: 'Webhook kunne ikke autentificeres.' });
  }
  const gatewayPaymentId = request.body?.data?.paymentId;
  if (!gatewayPaymentId || typeof gatewayPaymentId !== 'string') return response.status(200).end();
  const { rows } = await pool.query('SELECT lp.id FROM payments p JOIN lunch_purchases lp ON lp.payment_id=p.id WHERE p.gateway_payment_id=$1', [gatewayPaymentId]);
  response.status(200).end();
  if (rows[0]) setImmediate(() => paymentService.verifyByPurchaseId(rows[0].id).catch((error) => {
    logger.warn({ paymentId: gatewayPaymentId, code: error.code }, 'Webhook-verificering kunne ikke gennemføres; betalingen forbliver afventende');
  }));
});
export default router;
