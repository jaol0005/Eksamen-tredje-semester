// Formålshandlers (plan.md, "Moduler og grænser"; plan2.md K1–K2). payments kender ikke
// frokost eller takeaway: hvert formål registrerer en handler for sin purpose.

/**
 * @typedef {object} CheckoutInfo
 * @property {string} recordId     formålets post (frokostkøbet; i fase 2 takeaway-bestillingen)
 * @property {string} pagePath     formålets betalingsside, fx /pay/{purchaseId}
 * @property {string} returnPath   formålets retur-side, der kalder verify
 * @property {string} description  teksten til gatewayen, fx "Frokost"
 *
 * @typedef {object} PurposeHandler
 * @property {(tx: { query: Function }, payment: object) => Promise<void>} onConfirmed
 *   kaldes i samme transaktion som bekræftelsen; en fejl ruller bekræftelsen tilbage
 * @property {(paymentId: string) => Promise<CheckoutInfo>} checkoutInfo
 */

export function createPurposeHandlers() {
  /** @type {Map<string, PurposeHandler>} */
  const handlers = new Map();

  return {
    /**
     * @param {string} purpose
     * @param {PurposeHandler} handler
     */
    register(purpose, handler) {
      if (
        typeof handler?.onConfirmed !== 'function' ||
        typeof handler?.checkoutInfo !== 'function'
      ) {
        throw new TypeError(`Handleren for ${purpose} skal have onConfirmed og checkoutInfo`);
      }
      handlers.set(purpose, handler);
    },
    /** @returns {PurposeHandler} */
    get(purpose) {
      const handler = handlers.get(purpose);
      if (!handler) throw new Error(`Ingen handler er registreret for formålet ${purpose}`);
      return handler;
    },
  };
}
