import { pool } from '../../db/index.js';
import { paymentGateway } from '../../adapters/payment-gateway/index.js';
import { PaymentService } from './payment.service.js';
import { logger } from '../../lib/logger.js';

const paymentService = new PaymentService();

export async function expireStalePayments(db = pool, gateway = paymentGateway) {
  const { rows } = await db.query(`SELECT lp.id AS purchase_id,p.gateway_payment_id
    FROM payments p JOIN lunch_purchases lp ON lp.payment_id=p.id
    WHERE p.status='pending' AND p.created_at < now()-interval '15 minutes'
      AND p.gateway_payment_id IS NOT NULL ORDER BY p.created_at LIMIT 100`);
  let processed = 0;
  for (const payment of rows) {
    try {
      const remote = await gateway.getPayment(payment.gateway_payment_id);
      if (remote.status === 'cancelled' || remote.status === 'expired' || remote.status === 'declined') {
        await paymentService.verifyByPurchaseId(payment.purchase_id);
        processed += 1;
      }
    } catch (error) {
      logger.warn({ code: error.code }, 'Afventende betaling kunne ikke afstemmes; den forbliver afventende');
    }
  }
  return processed;
}

export function startExpiryJob({ intervalMs = 60_000 } = {}) {
  const timer = setInterval(() => expireStalePayments().catch((error) => logger.error({ err: error }, 'Afstemningsjob fejlede')), intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
