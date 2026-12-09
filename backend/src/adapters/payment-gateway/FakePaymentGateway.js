// Test-adapter med styrbare udfald (C8, C11). Bruges i de automatiske tests og i en offline-demo
// (PAYMENT_GATEWAY=fake), hvor checkoutUrl peger på en lille testside i API'et.
import crypto from 'node:crypto';
import { GatewayError, GatewayTimeoutError, PaymentGateway, statusFromSummary } from './PaymentGateway.js';

export const OUTCOMES = ['approved', 'declined', 'cancelled', 'pending', 'timeout', 'amount_mismatch', 'reference_mismatch'];

export class FakePaymentGateway extends PaymentGateway {
  constructor({ checkoutBaseUrl = 'http://localhost:3000/api/fake-gateway/checkout' } = {}) {
    super();
    this.checkoutBaseUrl = checkoutBaseUrl;
    this.payments = new Map();
    this.calls = [];
    this.defaultOutcome = 'pending';
    this.failCreate = null; // 'timeout' | 'error'
    this.failCharge = null;
  }

  reset() {
    this.payments.clear();
    this.calls = [];
    this.defaultOutcome = 'pending';
    this.failCreate = null;
    this.failCharge = null;
  }

  /** Sæt udfaldet for en betaling (som om gæsten gjorde noget på betalingssiden). */
  setOutcome(gatewayPaymentId, outcome) {
    const p = this.payments.get(gatewayPaymentId);
    if (!p) throw new Error(`Ukendt betaling ${gatewayPaymentId}`);
    if (!OUTCOMES.includes(outcome)) throw new Error(`Ukendt udfald ${outcome}`);
    p.outcome = outcome;
    if (outcome === 'approved') p.reservedOre = p.amountOre;
    if (outcome === 'amount_mismatch') p.reservedOre = Math.max(1, p.amountOre - 100);
    if (outcome === 'reference_mismatch') p.reservedOre = p.amountOre;
    if (outcome === 'cancelled') p.cancelledOre = p.amountOre;
  }

  async createPayment({ paymentId, reference, amountOre, method, description, returnUrl, cancelUrl }) {
    this.calls.push({ op: 'create', paymentId, reference, amountOre });
    if (this.failCreate === 'timeout') throw new GatewayTimeoutError();
    if (this.failCreate === 'error') throw new GatewayError('Fake gateway afviste oprettelsen');
    const gatewayPaymentId = `fake_${crypto.randomUUID().replaceAll('-', '')}`;
    this.payments.set(gatewayPaymentId, {
      gatewayPaymentId,
      reference,
      amountOre,
      method,
      description,
      reservedOre: 0,
      chargedOre: 0,
      cancelledOre: 0,
      refundedOre: 0,
      outcome: this.defaultOutcome,
      returnUrl,
      cancelUrl,
      charges: new Map(),
    });
    if (this.defaultOutcome !== 'pending') this.setOutcome(gatewayPaymentId, this.defaultOutcome);
    return { gatewayPaymentId, checkoutUrl: `${this.checkoutBaseUrl}/${gatewayPaymentId}` };
  }

  async getPayment(gatewayPaymentId) {
    this.calls.push({ op: 'get', gatewayPaymentId });
    const p = this.payments.get(gatewayPaymentId);
    if (!p) throw new GatewayError(`Ukendt betaling ${gatewayPaymentId}`);
    if (p.outcome === 'timeout') throw new GatewayTimeoutError();
    return {
      gatewayPaymentId,
      reference: p.outcome === 'reference_mismatch' ? 'en-anden-reference' : p.reference,
      amountOre: p.amountOre,
      reservedOre: p.reservedOre,
      chargedOre: p.chargedOre,
      cancelledOre: p.cancelledOre,
      refundedOre: p.refundedOre,
      status: statusFromSummary({ ...p, declined: p.outcome === 'declined' }),
    };
  }

  async charge(gatewayPaymentId, amountOre, idempotencyKey) {
    this.calls.push({ op: 'charge', gatewayPaymentId, amountOre, idempotencyKey });
    if (this.failCharge === 'timeout') throw new GatewayTimeoutError();
    const p = this.payments.get(gatewayPaymentId);
    if (!p) throw new GatewayError(`Ukendt betaling ${gatewayPaymentId}`);
    // Samme Idempotency-Key giver samme charge, som hos Nets.
    if (p.charges.has(idempotencyKey)) return { chargeId: p.charges.get(idempotencyKey) };
    if (p.cancelledOre > 0 || p.reservedOre < amountOre) throw new GatewayError('Intet reserveret beløb at trække');
    p.chargedOre += amountOre;
    const chargeId = `charge_${crypto.randomUUID().slice(0, 8)}`;
    p.charges.set(idempotencyKey, chargeId);
    return { chargeId };
  }

  async cancel(gatewayPaymentId, amountOre) {
    this.calls.push({ op: 'cancel', gatewayPaymentId, amountOre });
    const p = this.payments.get(gatewayPaymentId);
    if (!p) return;
    if (p.chargedOre > 0) throw new GatewayError('Kan ikke annullere et trukket beløb');
    p.cancelledOre = p.reservedOre || amountOre;
    p.outcome = 'cancelled';
  }

  async refund(gatewayPaymentId, chargeId, amountOre) {
    this.calls.push({ op: 'refund', gatewayPaymentId, chargeId, amountOre });
    const p = this.payments.get(gatewayPaymentId);
    if (!p) return;
    p.refundedOre += amountOre;
  }

  callsFor(op) {
    return this.calls.filter((c) => c.op === op);
  }
}
