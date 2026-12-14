import { randomUUID } from 'node:crypto';
import { config } from '../../config.js';

const allowed = new Set(['approved', 'declined', 'cancelled', 'expired', 'pending', 'timeout', 'amount_mismatch', 'reference_mismatch']);

export class FakePaymentGateway {
  #payments = new Map();
  #nextOutcome;

  constructor({ nextOutcome = 'approved' } = {}) { this.#nextOutcome = nextOutcome; }
  hasPayment(gatewayPaymentId) { return this.#payments.has(gatewayPaymentId); }
  setNextOutcome(outcome) {
    if (!allowed.has(outcome)) throw new TypeError(`Ukendt FakePaymentGateway-udfald: ${outcome}`);
    this.#nextOutcome = outcome;
  }

  async createPayment(payment) {
    const outcome = this.#nextOutcome;
    this.#nextOutcome = 'approved';
    const gatewayPaymentId = `fake_${randomUUID()}`;
    const state = { gatewayPaymentId, reference: payment.reference, amountOre: payment.amountOre, outcome, status: 'pending', chargeKey: null };
    this.#payments.set(gatewayPaymentId, state);
    const checkoutUrl = new URL(`/fake-checkout/${gatewayPaymentId}?purchaseId=${encodeURIComponent(payment.reference)}&purpose=${payment.purpose === 'takeaway' ? 'takeaway' : 'lunch'}`, config.PUBLIC_WEB_URL).toString();
    return { gateway: 'fake', gatewayPaymentId, checkoutUrl, status: 'pending' };
  }

  async getPayment(gatewayPaymentId) {
    const payment = this.#payments.get(gatewayPaymentId);
    if (!payment) throw Object.assign(new Error('Fake-betalingen blev ikke fundet.'), { code: 'GATEWAY_NOT_FOUND' });
    if (payment.outcome === 'timeout') throw Object.assign(new Error('Simuleret gateway-timeout.'), { code: 'GATEWAY_TIMEOUT' });
    if (payment.outcome === 'declined' || payment.outcome === 'cancelled') return { gatewayPaymentId, currency: 'DKK', status: payment.outcome, reference: payment.reference, amountOre: payment.amountOre, chargedAmountOre: 0 };
    if (payment.outcome === 'expired') return { gatewayPaymentId, currency: 'DKK', status: 'expired', reference: payment.reference, amountOre: payment.amountOre, chargedAmountOre: 0 };
    if (payment.outcome === 'pending') return { gatewayPaymentId, currency: 'DKK', status: 'pending', reference: payment.reference, amountOre: payment.amountOre, chargedAmountOre: 0 };
    return {
      gatewayPaymentId,
      currency: 'DKK',
      status: payment.status === 'charged' ? 'charged' : 'reserved',
      reference: payment.outcome === 'reference_mismatch' ? `${payment.reference}-other` : payment.reference,
      amountOre: payment.outcome === 'amount_mismatch' ? payment.amountOre + 1 : payment.amountOre,
      chargedAmountOre: payment.status === 'charged' ? payment.amountOre : 0,
    };
  }

  async charge(gatewayPaymentId, { idempotencyKey }) {
    const payment = this.#payments.get(gatewayPaymentId);
    if (!payment) throw Object.assign(new Error('Fake-betalingen blev ikke fundet.'), { code: 'GATEWAY_NOT_FOUND' });
    if (payment.chargeKey && payment.chargeKey !== idempotencyKey) throw new Error('Charge findes allerede med en anden idempotency key.');
    payment.chargeKey = idempotencyKey;
    payment.status = 'charged';
    return { status: 'charged', chargedAmountOre: payment.amountOre, reference: payment.reference, currency: 'DKK' };
  }

  async terminate(gatewayPaymentId) {
    const payment=this.#payments.get(gatewayPaymentId);
    if(!payment||payment.status==='charged') throw Object.assign(new Error('Betalingen kan ikke annulleres.'),{code:'GATEWAY_CONFLICT'});
    payment.outcome='cancelled';
  }
  async cancelReservation(gatewayPaymentId) { return this.terminate(gatewayPaymentId); }
}
