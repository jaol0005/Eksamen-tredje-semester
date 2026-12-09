// FakeNetsGateway: kun til automatiske tests og k6 (R3, C11). Opfører sig som Nets'
// testmiljø og kan styres pr. betaling: charged, reserved_only, declined, cancelled,
// forkert beløb, forkert reference og forsinkelse. Tæller alle kald.
import { randomUUID } from 'node:crypto';
import { GatewayError } from '../../http/errors.js';
import { PaymentGateway } from './PaymentGateway.js';

/**
 * @typedef {'created' | 'charged' | 'reserved_only' | 'declined' | 'cancelled' | 'amount_mismatch' | 'reference_mismatch'} FakeScenario
 *
 * @typedef {object} FakeBehaviour
 * @property {FakeScenario} [scenario]  hvad gatewayen svarer i getPayment
 * @property {boolean} [chargeFails]    charge() fejler (reserved_only uden mulighed for at trække)
 * @property {number} [delayMs]         forsinkelse på alle kald for betalingen
 * @property {number} [createDelayMs]   forsinkelse kun på createPayment
 */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class FakeNetsGateway extends PaymentGateway {
  /** @param {{ defaultScenario?: FakeScenario, checkoutMode?: 'embedded' | 'hosted' }} [options] */
  constructor(options = {}) {
    super();
    this.defaultScenario = options.defaultScenario ?? 'created';
    this.checkoutMode = options.checkoutMode ?? 'embedded';
    /** @type {Map<string, any>} gatewayPaymentId → tilstand */
    this.payments = new Map();
    /** @type {Map<string, FakeBehaviour>} paymentId (reference) → opførsel */
    this.behaviours = new Map();
    /** Opførsel for den næste betaling, der oprettes. */
    this.nextBehaviour = null;
    this.calls = {
      createPayment: [],
      describeCheckout: [],
      getPayment: [],
      charge: [],
      cancel: [],
    };
  }

  /** Styrer en betaling ud fra payments.id. */
  setBehaviour(paymentId, behaviour) {
    this.behaviours.set(paymentId, { ...this.behaviours.get(paymentId), ...behaviour });
  }

  /** Kortform: setScenario(paymentId, 'charged'). */
  setScenario(paymentId, scenario) {
    this.setBehaviour(paymentId, { scenario });
  }

  /** Gatewayens id for en betaling (payments.id). */
  gatewayIdFor(paymentId) {
    for (const [id, p] of this.payments) if (p.paymentId === paymentId) return id;
    return null;
  }

  /** Antal kald af en bestemt slags for en betaling (payments.id). */
  countCalls(kind, paymentId) {
    const gwId = this.gatewayIdFor(paymentId);
    return this.calls[kind].filter((c) => c.paymentId === paymentId || c.gatewayPaymentId === gwId)
      .length;
  }

  reset() {
    this.payments.clear();
    this.behaviours.clear();
    this.nextBehaviour = null;
    for (const k of Object.keys(this.calls)) this.calls[k] = [];
  }

  #behaviour(paymentId) {
    return this.behaviours.get(paymentId) ?? {};
  }

  async #delay(paymentId, extra = 0) {
    const ms = (this.#behaviour(paymentId).delayMs ?? 0) + extra;
    if (ms > 0) await sleep(ms);
  }

  #state(gatewayPaymentId) {
    const p = this.payments.get(gatewayPaymentId);
    if (!p) throw new GatewayError('Betalingen findes ikke hos gatewayen.');
    return p;
  }

  #checkout(gatewayPaymentId) {
    if (this.checkoutMode === 'hosted') {
      return {
        type: 'nets_hosted',
        netsPaymentId: gatewayPaymentId,
        hostedPaymentPageUrl: `https://test.checkout.dibspayment.eu/hostedpaymentpage/?pid=${gatewayPaymentId}`,
      };
    }
    return {
      type: 'nets_embedded',
      netsPaymentId: gatewayPaymentId,
      netsCheckoutKey: 'fake-checkout-key',
      netsCheckoutScriptUrl: 'https://test.checkout.dibspayment.eu/v1/checkout.js?v=1',
    };
  }

  async createPayment(input) {
    this.calls.createPayment.push({ ...input });
    if (input.method === 'apple_pay') {
      throw new GatewayError('Apple Pay håndteres ikke af Nets; den er altid simuleret.');
    }
    if (this.nextBehaviour) {
      this.setBehaviour(input.paymentId, this.nextBehaviour);
      this.nextBehaviour = null;
    }
    await this.#delay(input.paymentId, this.#behaviour(input.paymentId).createDelayMs ?? 0);
    const gatewayPaymentId = `fake_${randomUUID().replaceAll('-', '')}`;
    this.payments.set(gatewayPaymentId, {
      paymentId: input.paymentId,
      amountOre: input.amountOre,
      chargedOre: 0,
      cancelled: false,
    });
    return { gatewayPaymentId, checkout: this.#checkout(gatewayPaymentId) };
  }

  async describeCheckout(gatewayPaymentId) {
    this.calls.describeCheckout.push({ gatewayPaymentId });
    this.#state(gatewayPaymentId);
    return this.#checkout(gatewayPaymentId);
  }

  async getPayment(gatewayPaymentId) {
    const p = this.#state(gatewayPaymentId);
    this.calls.getPayment.push({ gatewayPaymentId, paymentId: p.paymentId });
    await this.#delay(p.paymentId);
    const scenario = this.#behaviour(p.paymentId).scenario ?? this.defaultScenario;
    const base = { reference: p.paymentId, reservedOre: 0, chargedOre: 0, cancelledOre: 0 };

    if (p.cancelled) {
      return { ...base, reservedOre: p.amountOre, cancelledOre: p.amountOre, outcome: 'cancelled' };
    }
    if (p.chargedOre > 0) {
      return { ...base, reservedOre: p.amountOre, chargedOre: p.chargedOre, outcome: 'charged' };
    }
    switch (scenario) {
      case 'charged':
        return { ...base, reservedOre: p.amountOre, chargedOre: p.amountOre, outcome: 'charged' };
      case 'reserved_only':
        return { ...base, reservedOre: p.amountOre, outcome: 'reserved_only' };
      case 'declined':
        return { ...base, outcome: 'declined' };
      case 'cancelled':
        return {
          ...base,
          reservedOre: p.amountOre,
          cancelledOre: p.amountOre,
          outcome: 'cancelled',
        };
      case 'amount_mismatch':
        return {
          ...base,
          reservedOre: p.amountOre - 100,
          chargedOre: p.amountOre - 100,
          outcome: 'charged',
        };
      case 'reference_mismatch':
        return {
          ...base,
          reference: randomUUID(),
          reservedOre: p.amountOre,
          chargedOre: p.amountOre,
          outcome: 'charged',
        };
      default:
        return { ...base, outcome: 'created' };
    }
  }

  async charge(gatewayPaymentId, amountOre, idempotencyKey) {
    const p = this.#state(gatewayPaymentId);
    this.calls.charge.push({ gatewayPaymentId, paymentId: p.paymentId, amountOre, idempotencyKey });
    await this.#delay(p.paymentId);
    if (this.#behaviour(p.paymentId).chargeFails) {
      throw new GatewayError('Beløbet kunne ikke trækkes hos gatewayen.');
    }
    if (p.cancelled) throw new GatewayError('Betalingen er annulleret hos gatewayen.');
    p.chargedOre = amountOre;
    return { chargedOre: p.chargedOre };
  }

  async cancel(gatewayPaymentId) {
    const p = this.#state(gatewayPaymentId);
    this.calls.cancel.push({ gatewayPaymentId, paymentId: p.paymentId });
    await this.#delay(p.paymentId);
    if (p.chargedOre === 0) p.cancelled = true;
  }
}
