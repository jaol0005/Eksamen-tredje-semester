// Interface til betalingsgatewayen (C8). Forretningslogikken kender kun dette interface;
// NetsGateway taler med Nets/Nexi testmiljø, FakePaymentGateway bruges i tests og offline-demo.
//
// Fælles status fra getPayment():
//   'pending'   – gæsten har ikke godkendt endnu
//   'reserved'  – beløbet er reserveret (kan trækkes)
//   'charged'   – beløbet er trukket
//   'declined'  – betalingen blev afvist
//   'cancelled' – betalingen blev annulleret
//   'refunded'  – beløbet er refunderet

export class GatewayError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'GatewayError';
    this.cause = cause;
  }
}

export class GatewayTimeoutError extends GatewayError {
  constructor(message = 'Betalingsgatewayen svarede ikke inden for timeouten') {
    super(message);
    this.name = 'GatewayTimeoutError';
  }
}

/* eslint-disable no-unused-vars */
export class PaymentGateway {
  /** @returns {Promise<{gatewayPaymentId: string, checkoutUrl: string}>} */
  async createPayment({ paymentId, reference, amountOre, method, description, returnUrl, cancelUrl, webhookUrl, webhookAuth }) {
    throw new Error('not implemented');
  }

  /** @returns {Promise<{gatewayPaymentId, reference, amountOre, reservedOre, chargedOre, cancelledOre, refundedOre, status}>} */
  async getPayment(gatewayPaymentId) {
    throw new Error('not implemented');
  }

  /** @returns {Promise<{chargeId: string}>} */
  async charge(gatewayPaymentId, amountOre, idempotencyKey) {
    throw new Error('not implemented');
  }

  async cancel(gatewayPaymentId, amountOre) {
    throw new Error('not implemented');
  }

  async refund(gatewayPaymentId, chargeId, amountOre) {
    throw new Error('not implemented');
  }
}
/* eslint-enable no-unused-vars */

/** Udleder fælles status ud fra beløbene, som Nets rapporterer dem. */
export function statusFromSummary({ amountOre, reservedOre = 0, chargedOre = 0, cancelledOre = 0, refundedOre = 0, declined = false }) {
  if (refundedOre > 0) return 'refunded';
  if (cancelledOre > 0) return 'cancelled';
  if (chargedOre >= amountOre && amountOre > 0) return 'charged';
  if (reservedOre > 0) return 'reserved';
  if (declined) return 'declined';
  return 'pending';
}
