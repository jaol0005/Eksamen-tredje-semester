import { config } from '../../config.js';

function amountToDkkMinorUnits(amountOre) { return amountOre; }

export class NetsGateway {
  constructor({ fetchImpl = fetch, settings = config } = {}) {
    this.fetch = fetchImpl;
    this.config = settings;
    this.baseUrl = settings.NETS_API_URL.replace(/\/$/, '');
  }

  async #request(path, { method = 'GET', body, idempotencyKey } = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.NETS_TIMEOUT_MS);
    try {
      const response = await this.fetch(`${this.baseUrl}${path}`, {
        method,
        signal: controller.signal,
        headers: {
          Authorization: this.config.NETS_API_SECRET,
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
    const origin = new URL(this.config.PUBLIC_WEB_URL);
    if (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && origin.hostname === 'localhost')) throw Object.assign(new Error('Checkout kræver localhost eller HTTPS.'), { code: 'NETS_HTTPS_REQUIRED' });
    const checkoutUrl = new URL(`/${payment.purpose === 'takeaway' ? 'takeaway' : 'lunch'}/checkout?purchaseId=${encodeURIComponent(payment.reference)}`, this.config.PUBLIC_WEB_URL).toString();
    const webhookUrl = new URL('/api/payments/webhooks/nets', this.config.PUBLIC_WEB_URL).toString();
    const webhooks = origin.protocol === 'https:' && this.config.NETS_WEBHOOK_AUTH
      ? { webHooks: [{ eventName: 'payment.reservation.created.v2', url: webhookUrl, authorization: this.config.NETS_WEBHOOK_AUTH }] }
      : undefined;
    const grossAmount = amountToDkkMinorUnits(payment.amountOre);
    const netAmount = Math.round(grossAmount / 1.25);
    const taxAmount = grossAmount - netAmount;
    const result = await this.#request('/v1/payments', {
      method: 'POST',
      idempotencyKey: payment.reference,
      body: {
        order: {
          amount: amountToDkkMinorUnits(payment.amountOre),
          currency: 'DKK',
          reference: payment.reference,
          items: [{ reference: payment.purpose === 'takeaway' ? 'takeaway' : 'lunch', name: payment.purpose === 'takeaway' ? 'Takeaway' : 'Frokost', quantity: 1, unit: 'pcs', unitPrice: netAmount, taxRate: 2500, taxAmount, grossTotalAmount: grossAmount, netTotalAmount: netAmount }],
        },
        checkout: {
          integrationType: 'EmbeddedCheckout',
          url: checkoutUrl,
          termsUrl: new URL('/terms.html', this.config.PUBLIC_WEB_URL).toString(),
          charge: false,
          merchantHandlesConsumerData: true,
        },
        paymentMethodsConfiguration: [{ name: 'Card', enabled: true }],
        myReference: payment.reference,
        ...(webhooks ? { notifications: webhooks } : {}),
      },
    });
    if (!result.paymentId) throw Object.assign(new Error('Nets oprettede ikke en checkout.'), { code: 'GATEWAY_INVALID_RESPONSE' });
    return { gateway: 'nets_test', gatewayPaymentId: result.paymentId, checkoutUrl, status: 'pending' };
  }

  async getPayment(gatewayPaymentId) {
    const result = await this.#request(`/v1/payments/${encodeURIComponent(gatewayPaymentId)}`);
    const payment = result.payment ?? result;
    const summary = payment.summary ?? {};
    const state = payment.status ?? payment.state ?? 'pending';
    const expiresAt = Date.parse(payment.checkout?.expiresAt ?? '');
    const status = Number(summary.cancelledAmount ?? 0) > 0 ? 'cancelled'
      : Number(summary.chargedAmount ?? 0) > 0 || /charged|captured|settled/i.test(state) ? 'charged'
      : /cancel|terminated|abandoned/i.test(state) ? 'cancelled'
        : /expir/i.test(state) ? 'expired'
          : /declin|fail|rejected/i.test(state) ? 'declined'
          : Number(summary.reservedAmount ?? 0) > 0 || /^(reserved|authorized)$/i.test(state) ? 'reserved'
            : Number.isFinite(expiresAt) && expiresAt <= Date.now() ? 'expired' : 'pending';
    return {
      gatewayPaymentId: payment.paymentId ?? payment.id ?? result.paymentId ?? result.id,
      status,
      reference: payment.order?.reference ?? payment.orderDetails?.reference ?? payment.myReference ?? payment.reference,
      amountOre: Number(payment.order?.amount ?? payment.orderDetails?.amount ?? summary.reservedAmount ?? summary.chargedAmount ?? 0),
      chargedAmountOre: Number(summary.chargedAmount ?? 0),
      reservedAmountOre: Number(summary.reservedAmount ?? 0),
      currency: payment.order?.currency ?? payment.orderDetails?.currency ?? payment.currency,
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

  async terminate(gatewayPaymentId) {
    await this.#request(`/v1/payments/${encodeURIComponent(gatewayPaymentId)}/terminate`, {method:'PUT'});
  }

  async cancelReservation(gatewayPaymentId, amountOre, idempotencyKey) {
    await this.#request(`/v1/payments/${encodeURIComponent(gatewayPaymentId)}/cancels`, {method:'POST',idempotencyKey,body:{amount:amountOre}});
  }
}
