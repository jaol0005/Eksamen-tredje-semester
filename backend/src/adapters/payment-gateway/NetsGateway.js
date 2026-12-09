import { config } from '../../config.js';

function amountToDkkMinorUnits(amountOre) { return amountOre; }

export class NetsGateway {
  constructor({ fetchImpl = fetch } = {}) {
    this.fetch = fetchImpl;
    this.baseUrl = config.NETS_API_URL.replace(/\/$/, '');
  }

  async #request(path, { method = 'GET', body, idempotencyKey } = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), config.NETS_TIMEOUT_MS);
    try {
      const response = await this.fetch(`${this.baseUrl}${path}`, {
        method,
        signal: controller.signal,
        headers: {
          Authorization: config.NETS_API_SECRET,
          Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey.slice(0, 63) } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const data = response.status === 204 ? {} : await response.json().catch(() => ({}));
      if (!response.ok) throw Object.assign(new Error(`Nets API svarede HTTP ${response.status}.`), { code: 'NETS_HTTP_ERROR', status: response.status });
      return data;
    } catch (error) {
      if (error.name === 'AbortError') throw Object.assign(new Error('Nets API svarede ikke inden for tidsgrænsen.'), { code: 'GATEWAY_TIMEOUT' });
      throw error;
    } finally { clearTimeout(timeout); }
  }

  async createPayment(payment) {
    if (new URL(config.PUBLIC_WEB_URL).protocol !== 'https:') {
      throw Object.assign(new Error('Nets checkout kræver en registreret HTTPS-returadresse.'), { code: 'NETS_HTTPS_REQUIRED' });
    }
    const returnUrl = new URL(`/lunch/return?purchaseId=${encodeURIComponent(payment.reference)}`, config.PUBLIC_WEB_URL).toString();
    const webhookUrl = new URL('/api/payments/webhooks/nets', config.PUBLIC_WEB_URL).toString();
    const webhooks = new URL(config.PUBLIC_WEB_URL).protocol === 'https:' && config.NETS_WEBHOOK_AUTH
      ? { webHooks: [{ eventName: 'payment.reservation.created.v2', url: webhookUrl, authorization: config.NETS_WEBHOOK_AUTH }] }
      : undefined;
    const result = await this.#request('/v1/payments', {
      method: 'POST',
      idempotencyKey: payment.reference,
      body: {
        order: {
          amount: amountToDkkMinorUnits(payment.amountOre),
          currency: 'DKK',
          reference: payment.reference,
          items: [{ reference: 'lunch', name: 'Frokost', quantity: 1, unit: 'pcs', unitPrice: amountToDkkMinorUnits(payment.amountOre), taxRate: 0, taxAmount: 0, grossTotalAmount: payment.amountOre, netTotalAmount: payment.amountOre }],
        },
        checkout: {
          integrationType: 'HostedPaymentPage',
          returnUrl,
          cancelUrl: returnUrl,
          termsUrl: new URL('/terms.html', config.PUBLIC_WEB_URL).toString(),
          consumerType: { default: 'B2C' },
        },
        myReference: payment.reference,
        ...(webhooks ? { notifications: webhooks } : {}),
      },
    });
    if (!result.paymentId || !result.hostedPaymentPageUrl) throw Object.assign(new Error('Nets oprettede ikke en hosted checkout.'), { code: 'GATEWAY_INVALID_RESPONSE' });
    return { gateway: 'nets_test', gatewayPaymentId: result.paymentId, checkoutUrl: result.hostedPaymentPageUrl, status: 'pending' };
  }

  async getPayment(gatewayPaymentId) {
    const result = await this.#request(`/v1/payments/${encodeURIComponent(gatewayPaymentId)}`);
    const payment = result.payment ?? result;
    const summary = payment.summary ?? {};
    const state = payment.status ?? payment.state ?? 'pending';
    const status = Number(summary.chargedAmount ?? 0) > 0 || /charged|captured|settled/i.test(state) ? 'charged'
      : /cancel|terminated|abandoned/i.test(state) ? 'cancelled'
        : /expir/i.test(state) ? 'expired'
        : /declin|fail|rejected/i.test(state) ? 'declined'
          : /reserved|authorized|created|pending|checkout/i.test(state) ? 'reserved' : 'pending';
    return {
      status,
      reference: payment.order?.reference ?? payment.orderDetails?.reference ?? payment.myReference ?? payment.reference,
      amountOre: Number(payment.order?.amount ?? payment.orderDetails?.amount ?? summary.reservedAmount ?? summary.chargedAmount ?? 0),
      chargedAmountOre: Number(summary.chargedAmount ?? 0),
      reservedAmountOre: Number(summary.reservedAmount ?? 0),
      rawStatus: state,
    };
  }

  async charge(gatewayPaymentId, payment) {
    const result = await this.#request(`/v1/payments/${encodeURIComponent(gatewayPaymentId)}/charges`, {
      method: 'POST', idempotencyKey: payment.idempotencyKey,
      body: { amount: amountToDkkMinorUnits(payment.amountOre) },
    });
    const charge = result.charge ?? result;
    return { status: 'charged', chargedAmountOre: Number(charge.amount ?? payment.amountOre), reference: payment.reference };
  }
}
