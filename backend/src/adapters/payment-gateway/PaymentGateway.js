// Interfacet for betalingsgateways (plan.md, "Adapter-interfaces"; R3, C8).
// PaymentService kender kun dette interface. Implementeringer: NetsGateway,
// SimulatedWalletGateway og FakeNetsGateway (kun tests og k6).

/**
 * @typedef {'card' | 'mobilepay' | 'apple_pay'} PaymentMethod
 * @typedef {'nets_test' | 'simulated'} PaymentChannel
 *
 * @typedef {object} CreatePaymentInput
 * @property {string} paymentId   payments.id; sendes som reference til gatewayen
 * @property {number} amountOre   beløb i øre
 * @property {PaymentMethod} method
 * @property {string} pageUrl     formålets betalingsside (fx /pay/{purchaseId})
 * @property {string} returnUrl   formålets retur-side, der kalder verify
 * @property {string} [description] tekst til gatewayen, fx "Frokost"
 *
 * @typedef {object} GatewayCheckout
 * Data til kontraktens Checkout-skema (uden purchaseId, amountOre og banners).
 * @property {'nets_embedded' | 'nets_hosted' | 'simulated'} type
 * @property {string | null} [netsPaymentId]
 * @property {string | null} [netsCheckoutKey]
 * @property {string | null} [netsCheckoutScriptUrl]
 * @property {string | null} [hostedPaymentPageUrl]
 * @property {string | null} [simulatedPaymentId]
 *
 * @typedef {'created' | 'reserved_only' | 'charged' | 'declined' | 'cancelled'} GatewayOutcome
 *
 * @typedef {object} GatewayPayment
 * @property {string | null} reference  den reference, gatewayen har (skal være payments.id)
 * @property {number} reservedOre
 * @property {number} chargedOre
 * @property {number} cancelledOre
 * @property {GatewayOutcome} outcome
 */

/**
 * @interface
 */
export class PaymentGateway {
  /**
   * Opretter betalingen hos gatewayen.
   * @param {CreatePaymentInput} _input
   * @returns {Promise<{ gatewayPaymentId: string, checkout: GatewayCheckout }>}
   */
  async createPayment(_input) {
    throw new Error('Ikke implementeret');
  }

  /**
   * Data til betalingssiden for en betaling, der allerede er oprettet hos gatewayen
   * (bruges, når betalingssiden genindlæses).
   * @param {string} _gatewayPaymentId
   * @returns {Promise<GatewayCheckout>}
   */
  async describeCheckout(_gatewayPaymentId) {
    throw new Error('Ikke implementeret');
  }

  /**
   * Henter status hos gatewayen. Det er den eneste kilde til, om betalingen er gennemført (C2).
   * @param {string} _gatewayPaymentId
   * @returns {Promise<GatewayPayment>}
   */
  async getPayment(_gatewayPaymentId) {
    throw new Error('Ikke implementeret');
  }

  /**
   * Trækker et reserveret beløb. Idempotent for samme idempotencyKey.
   * @param {string} _gatewayPaymentId
   * @param {number} _amountOre
   * @param {string} _idempotencyKey payments.id
   * @returns {Promise<{ chargedOre: number }>}
   */
  async charge(_gatewayPaymentId, _amountOre, _idempotencyKey) {
    throw new Error('Ikke implementeret');
  }

  /**
   * Annullerer reservationen.
   * @param {string} _gatewayPaymentId
   * @returns {Promise<void>}
   */
  async cancel(_gatewayPaymentId) {
    throw new Error('Ikke implementeret');
  }
}
