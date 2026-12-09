// NetsGateway: Nexi Checkout (tidl. Nets Easy) Payment API v1 i testmiljøet (R1, C2, C7, C8).
// - POST /v1/payments                  opretter betalingen (reference = payments.id, beløb i øre, DKK)
// - GET  /v1/payments/{id}             status (summary) og reference (orderDetails.reference)
// - POST /v1/payments/{id}/charges     trækker beløbet (Idempotency-Key = payments.id)
// - POST /v1/payments/{id}/cancels     annullerer reservationen
// NETS_SECRET_KEY sendes kun i Authorization-headeren og logges aldrig.
import { GatewayError, GatewayTimeoutError } from '../../http/errors.js';
import { PaymentGateway } from './PaymentGateway.js';

const CHECKOUT_SCRIPT_TEST = 'https://test.checkout.dibspayment.eu/v1/checkout.js?v=1';
const CHECKOUT_SCRIPT_LIVE = 'https://checkout.dibspayment.eu/v1/checkout.js?v=1';

// Den eneste metode, Nets må tilbyde for betalingen (paymentMethodsConfiguration). Står én metode
// i listen, er alle andre slået fra, også Nets' Apple Pay og ekspresknapper. Apple Pay går altid
// gennem SimulatedWalletGateway (R2, princip 2 og 7). Afprøvet mod Nets' testmiljø 2026-12-09.
const NETS_METHOD = { card: 'Card', mobilepay: 'MobilePay' };

export class NetsGateway extends PaymentGateway {
  /**
   * @param {{
   *   config: {
   *     NETS_API_URL: string, NETS_SECRET_KEY: string, NETS_CHECKOUT_KEY: string,
   *     NETS_WEBHOOK_AUTH: string, NETS_TIMEOUT_MS: number, CARD_CHECKOUT_MODE: 'embedded' | 'hosted',
   *     PUBLIC_WEB_URL: string,
   *   },
   *   fetch?: typeof fetch,
   * }} deps
   */
  constructor({ config, fetch: fetchImpl = globalThis.fetch }) {
    super();
    this.config = config;
    this.fetch = fetchImpl;
    this.baseUrl = config.NETS_API_URL.replace(/\/$/, '');
    this.scriptUrl = this.baseUrl.includes('test.') ? CHECKOUT_SCRIPT_TEST : CHECKOUT_SCRIPT_LIVE;
  }

  async #request(method, path, { body, headers = {} } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.NETS_TIMEOUT_MS);
    let res;
    try {
      res = await this.fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          Authorization: this.config.NETS_SECRET_KEY,
          Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch (err) {
      if (err?.name === 'AbortError') throw new GatewayTimeoutError();
      throw new GatewayError(undefined, {
        cause: new Error(`Nets kunne ikke nås: ${err?.message}`),
      });
    } finally {
      clearTimeout(timer);
    }
    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { raw: text.slice(0, 500) };
      }
    }
    if (!res.ok) {
      // Fejlsvaret fra Nets kommer med i loggen (uden nøglen) via cause.
      throw new GatewayError(undefined, {
        cause: new Error(
          `Nets svarede ${res.status} på ${method} ${path}: ${JSON.stringify(data)}`,
        ),
      });
    }
    return data;
  }

  #webUrl(path) {
    return new URL(path, this.config.PUBLIC_WEB_URL).toString();
  }

  /** Webhooks kræver en offentlig HTTPS-adresse; uden den klarer afstemningsjobbet det (R5). */
  #webhooks() {
    if (!this.config.PUBLIC_WEB_URL.startsWith('https://')) return undefined;
    const url = this.#webUrl('/api/payments/webhooks/nets');
    const events = [
      'payment.reservation.created.v2',
      'payment.charge.created.v2',
      'payment.cancel.created',
    ];
    return {
      webHooks: events.map((eventName) => ({
        eventName,
        url,
        authorization: this.config.NETS_WEBHOOK_AUTH,
      })),
    };
  }

  #checkoutFor(gatewayPaymentId, hostedPaymentPageUrl = null) {
    if (this.config.CARD_CHECKOUT_MODE === 'hosted') {
      return { type: 'nets_hosted', netsPaymentId: gatewayPaymentId, hostedPaymentPageUrl };
    }
    return {
      type: 'nets_embedded',
      netsPaymentId: gatewayPaymentId,
      netsCheckoutKey: this.config.NETS_CHECKOUT_KEY,
      netsCheckoutScriptUrl: this.scriptUrl,
    };
  }

  async createPayment({
    paymentId,
    amountOre,
    method = 'card',
    pageUrl,
    returnUrl,
    description = 'Frokost',
  }) {
    const netsMethod = NETS_METHOD[method];
    if (!netsMethod) {
      throw new GatewayError(undefined, {
        cause: new Error(`Metoden ${method} håndteres ikke af Nets`),
      });
    }
    const hosted = this.config.CARD_CHECKOUT_MODE === 'hosted';
    const body = {
      order: {
        items: [
          {
            reference: 'frokost',
            name: description,
            quantity: 1,
            unit: 'stk',
            unitPrice: amountOre,
            grossTotalAmount: amountOre,
            netTotalAmount: amountOre,
          },
        ],
        amount: amountOre,
        currency: 'DKK',
        reference: paymentId,
      },
      checkout: {
        integrationType: hosted ? 'HostedPaymentPage' : 'EmbeddedCheckout',
        ...(hosted ? { returnUrl, cancelUrl: returnUrl } : { url: pageUrl }),
        termsUrl: this.#webUrl('/vilkaar'),
        // Beløbet reserveres kun; backenden trækker det selv efter verificeringen (R4).
        charge: false,
        // Ingen consumer-data: Nets beder kun om kortnummer, udløb og CVC (dataminimering, C7).
        merchantHandlesConsumerData: true,
      },
      paymentMethodsConfiguration: [{ name: netsMethod, enabled: true }],
      notifications: this.#webhooks(),
    };
    const data = await this.#request('POST', '/v1/payments', { body });
    if (!data?.paymentId)
      throw new GatewayError(undefined, { cause: new Error('Nets gav intet paymentId') });
    return {
      gatewayPaymentId: data.paymentId,
      checkout: this.#checkoutFor(data.paymentId, data.hostedPaymentPageUrl ?? null),
    };
  }

  async describeCheckout(gatewayPaymentId) {
    if (this.config.CARD_CHECKOUT_MODE !== 'hosted') return this.#checkoutFor(gatewayPaymentId);
    const data = await this.#request('GET', `/v1/payments/${encodeURIComponent(gatewayPaymentId)}`);
    return this.#checkoutFor(gatewayPaymentId, data?.payment?.checkout?.url ?? null);
  }

  async getPayment(gatewayPaymentId) {
    const data = await this.#request('GET', `/v1/payments/${encodeURIComponent(gatewayPaymentId)}`);
    const payment = data?.payment ?? {};
    const summary = payment.summary ?? {};
    const reservedOre = summary.reservedAmount ?? 0;
    const chargedOre = summary.chargedAmount ?? 0;
    const cancelledOre = summary.cancelledAmount ?? 0;
    let outcome = 'created';
    if (cancelledOre > 0) outcome = 'cancelled';
    else if (chargedOre > 0) outcome = 'charged';
    else if (reservedOre > 0) outcome = 'reserved_only';
    return {
      reference: payment.orderDetails?.reference ?? null,
      reservedOre,
      chargedOre,
      cancelledOre,
      outcome,
    };
  }

  async charge(gatewayPaymentId, amountOre, idempotencyKey) {
    await this.#request('POST', `/v1/payments/${encodeURIComponent(gatewayPaymentId)}/charges`, {
      body: { amount: amountOre },
      headers: { 'Idempotency-Key': idempotencyKey },
    });
    return { chargedOre: amountOre };
  }

  async cancel(gatewayPaymentId) {
    const status = await this.getPayment(gatewayPaymentId);
    // Uden reservation er der intet at annullere; betalingen hos Nets udløber af sig selv.
    if (status.reservedOre === 0 || status.chargedOre > 0 || status.cancelledOre > 0) return;
    await this.#request('POST', `/v1/payments/${encodeURIComponent(gatewayPaymentId)}/cancels`, {
      body: { amount: status.reservedOre },
    });
  }
}
