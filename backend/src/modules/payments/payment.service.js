import { pool, withTransaction } from '../../db/index.js';
import { paymentGateway } from '../../adapters/payment-gateway/index.js';

function safeFailureReason(status) {
  if (status === 'declined') return 'declined';
  if (status === 'cancelled') return 'cancelled';
  if (status === 'expired') return 'expired';
  return null;
}

export class PaymentService {
  constructor({ gateway = paymentGateway, db = pool, onConfirmed = async () => {} } = {}) { this.gateway = gateway; this.db = db; this.onConfirmed = onConfirmed; }

  async verifyByPurchaseId(purchaseId) {
    const { rows } = await this.db.query(`SELECT p.*, lp.id AS purchase_id, lp.service_date
      FROM lunch_purchases lp JOIN payments p ON p.id=lp.payment_id WHERE lp.id=$1`, [purchaseId]);
    const payment = rows[0];
    if (!payment) throw Object.assign(new Error('Købet blev ikke fundet.'), { status: 404, code: 'NOT_FOUND' });
    if (payment.status !== 'pending') return payment;

    let remote;
    try { remote = await this.gateway.getPayment(payment.gateway_payment_id); }
    catch (error) {
      if (error.code === 'GATEWAY_TIMEOUT') return payment;
      throw error;
    }
    if (remote.reference !== payment.gateway_reference || remote.amountOre !== payment.amount_ore) {
      return this.#fail(payment.id, 'amount_mismatch');
    }
    const failureReason = safeFailureReason(remote.status);
    if (failureReason) return this.#fail(payment.id, failureReason);
    if (remote.status !== 'reserved' && remote.status !== 'charged') return payment;

    let charge;
    try {
      charge = remote.status === 'charged'
        ? { ...remote, status: 'charged', chargedAmountOre: remote.chargedAmountOre }
        : await this.gateway.charge(payment.gateway_payment_id, { idempotencyKey: payment.id, amountOre: payment.amount_ore, reference: payment.gateway_reference });
    } catch { return payment; }
    if (charge.status !== 'charged' || charge.reference !== payment.gateway_reference || charge.chargedAmountOre !== payment.amount_ore) {
      return this.#fail(payment.id, 'amount_mismatch');
    }
    let verified;
    try { verified = await this.gateway.getPayment(payment.gateway_payment_id); }
    catch { return payment; }
    if (verified.reference !== payment.gateway_reference || verified.amountOre !== payment.amount_ore || verified.chargedAmountOre !== payment.amount_ore) {
      return this.#fail(payment.id, 'amount_mismatch');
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
