import { pool } from '../../db/index.js';
import { paymentGateway } from '../../adapters/payment-gateway/index.js';
import { PaymentService } from './payment.service.js';
import { logger } from '../../lib/logger.js';
import { config } from '../../config.js';

const paymentService = new PaymentService();

export async function expireStalePayments(db = pool, gateway = paymentGateway) {
  const { rows } = await db.query(`SELECT lp.id AS purchase_id,p.gateway_payment_id
    FROM payments p JOIN lunch_purchases lp ON lp.payment_id=p.id
    WHERE p.status='pending' AND p.created_at < now()-interval '20 seconds'
      AND p.gateway=$1 AND p.gateway_payment_id IS NOT NULL ORDER BY p.created_at LIMIT 100`, [config.PAYMENT_GATEWAY]);
  let processed = 0;
  for (const payment of rows) {
    try {
      const service = gateway === paymentGateway ? paymentService : new PaymentService({ gateway, db });
      await service.verifyByPurchaseId(payment.purchase_id);
      processed += 1;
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
