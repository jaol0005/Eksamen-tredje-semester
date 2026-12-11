import { pool, withTransaction } from '../../db/index.js';
import { paymentGateway } from '../../adapters/payment-gateway/index.js';
import pg from 'pg';
import { config } from '../../config.js';

// Keep advisory-lock connections separate from the query pool: otherwise a
// burst of simultaneous verifications can occupy every query connection.
const lockPool = new pg.Pool({ connectionString: config.DATABASE_URL, max: 2, idleTimeoutMillis: 10000, connectionTimeoutMillis: config.DB_CONNECT_TIMEOUT_MS });

function safeFailureReason(status) {
  if (status === 'declined') return 'declined';
  if (status === 'cancelled') return 'cancelled';
  if (status === 'expired') return 'expired';
  return null;
}

export async function withPaymentLock(paymentId, action) {
  const client=await lockPool.connect();
  let locked=false;
  try { await client.query('SELECT pg_advisory_lock(hashtextextended($1,0))',[`payment:${paymentId}`]); locked=true; return await action(); }
  finally { try { if(locked) await client.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[`payment:${paymentId}`]); } finally { client.release(); } }
}

export class PaymentService {
  constructor({ gateway = paymentGateway, db = pool, onConfirmed = async () => {} } = {}) { this.gateway = gateway; this.db = db; this.onConfirmed = onConfirmed; }

  async verifyByPurchaseId(purchaseId) {
    const { rows } = await this.db.query(`SELECT p.*, lp.id AS purchase_id, lp.service_date, LEAST(lp.receipt_expires_at,t.pickup_at) AS receipt_expires_at, (t.id IS NOT NULL) AS has_takeaway, now() AS server_time
      FROM lunch_purchases lp JOIN payments p ON p.id=lp.payment_id LEFT JOIN takeaway_orders t ON t.payment_id=p.id WHERE lp.id=$1`, [purchaseId]);
    return this.verifyPayment(rows[0]);
  }

  async verifyByTakeawayId(orderId) {
    const { rows } = await this.db.query(`SELECT p.*, o.id AS purchase_id, LEAST(o.pickup_at,lp.receipt_expires_at) AS receipt_expires_at, now() AS server_time FROM takeaway_orders o JOIN payments p ON p.id=o.payment_id LEFT JOIN lunch_purchases lp ON lp.payment_id=p.id WHERE o.id=$1`, [orderId]);
    return this.verifyPayment(rows[0]);
  }

  async verifyPayment(payment) {
    if (!payment) throw Object.assign(new Error('Købet blev ikke fundet.'), { status: 404, code: 'NOT_FOUND' });
    if (this.db===pool) return withPaymentLock(payment.id,async()=>{
      const current=await this.db.query('SELECT status FROM payments WHERE id=$1',[payment.id]);
      if(!current.rows[0]||current.rows[0].status!=='pending') return {...payment,status:current.rows[0]?.status??payment.status};
      return this.verifyUnlocked(payment);
    });
    return this.verifyUnlocked(payment);
  }

  async verifyUnlocked(payment) {
    if (payment.status !== 'pending') return payment;

    let remote;
    try { remote = await this.gateway.getPayment(payment.gateway_payment_id); }
    catch (error) {
      if (error.code === 'GATEWAY_TIMEOUT') return payment;
      throw error;
    }
    if (remote.gatewayPaymentId !== payment.gateway_payment_id || remote.reference !== payment.gateway_reference
      || remote.amountOre !== payment.amount_ore || remote.currency !== 'DKK') {
      return payment;
    }
    if (remote.status !== 'charged' && (remote.chargedAmountOre ?? 0) > 0) return payment;
    const failureReason = safeFailureReason(remote.status);
    if (failureReason) return this.#fail(payment.id, failureReason);
    if (remote.status !== 'reserved' && remote.status !== 'charged') return payment;

    // A reservation that reaches us after closing must not be captured for an
    // already expired lunch. An already captured payment still needs recording.
    if (remote.status === 'reserved' && payment.receipt_expires_at && payment.server_time
      && new Date(payment.receipt_expires_at) <= new Date(payment.server_time)) return payment;

    let charge;
    try {
      charge = remote.status === 'charged'
        ? { ...remote, status: 'charged', chargedAmountOre: remote.chargedAmountOre }
        : await this.gateway.charge(payment.gateway_payment_id, { idempotencyKey: payment.id, amountOre: payment.amount_ore, reference: payment.gateway_reference });
    } catch { return payment; }
    if (charge.status !== 'charged' || charge.reference !== payment.gateway_reference || charge.chargedAmountOre !== payment.amount_ore
      || (charge.currency !== undefined && charge.currency !== 'DKK')) {
      return payment;
    }
    let verified;
    try { verified = await this.gateway.getPayment(payment.gateway_payment_id); }
    catch { return payment; }
    if (verified.gatewayPaymentId !== payment.gateway_payment_id || verified.reference !== payment.gateway_reference
      || verified.amountOre !== payment.amount_ore || verified.chargedAmountOre !== payment.amount_ore || verified.currency !== 'DKK') {
      return payment;
    }
    if (verified.status !== 'charged') return payment;
    return withTransaction(async (client) => {
      const current = await client.query('SELECT * FROM payments WHERE id=$1 FOR UPDATE', [payment.id]);
      if (!current.rows[0] || current.rows[0].status !== 'pending') return current.rows[0] ?? payment;
      const { rows: updated } = await client.query(`UPDATE payments SET status='confirmed',confirmed_at=now()
        WHERE id=$1 AND status='pending' RETURNING *`, [payment.id]);
      if (!updated[0]) {
        const latest = await client.query('SELECT * FROM payments WHERE id=$1', [payment.id]);
        return latest.rows[0] ?? payment;
      }
      if (payment.has_takeaway) await client.query("UPDATE takeaway_orders SET status='paid',updated_at=now() WHERE payment_id=$1 AND status='pending'",[payment.id]);
      await this.onConfirmed(updated[0], client);
      return updated[0];
    }, this.db);
  }

  async #fail(paymentId, failureReason) {
    return withTransaction(async (client) => {
      const { rows } = await client.query(`UPDATE payments SET status='failed',failure_reason=$2,failed_at=now()
        WHERE id=$1 AND status='pending' RETURNING *`, [paymentId, failureReason]);
      if (rows[0]) return rows[0];
      const current = await client.query('SELECT * FROM payments WHERE id=$1', [paymentId]);
      return current.rows[0];
    }, this.db);
  }
}
