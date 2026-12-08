// Adapter mod Nets/Nexi Checkout Payment API v1 i testmiljøet (research-fase1.md R1).
// Kun den hostede betalingsside bruges, så vores server aldrig ser kortdata (C7).
// Status hentes altid med GET /v1/payments/{id}; webhooks er kun et signal (C2).
//
// OBS (T017): Felterne er skrevet ud fra Nexi Checkouts dokumentation (læst 2026-12-07/08) og
// skal afprøves mod gruppens testkonto. Afvigelser noteres i .specify/research-fase1.md (R1).
import { GatewayError, GatewayTimeoutError, PaymentGateway, statusFromSummary } from './PaymentGateway.js';

const VAT_RATE = 2500; // 25,00 % i Nexis format (procent * 100)

export class NetsGateway extends PaymentGateway {
  constructor({ apiUrl, secretKey, timeoutMs = 10000, termsUrl, fetchImpl = fetch }) {
    super();
    this.apiUrl = apiUrl.replace(/\/$/, '');
    this.secretKey = secretKey;
    this.timeoutMs = timeoutMs;
    this.termsUrl = termsUrl;
    this.fetch = fetchImpl;
  }

  async request(method, path, body, extraHeaders = {}) {
    let res;
    try {
      res = await this.fetch(`${this.apiUrl}${path}`, {
        method,
        headers: {
          Authorization: this.secretKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...extraHeaders,
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') throw new GatewayTimeoutError();
      throw new GatewayError(`Nets kunne ikke kontaktes: ${err.message}`, err);
    }
    const text = await res.text();
    const json = text ? safeJson(text) : {};
    if (!res.ok) {
      // Svaret logges ikke i sin helhed; det kan indeholde betalingsoplysninger.
      throw new GatewayError(`Nets svarede ${res.status} på ${method} ${path.split('/').slice(0, 3).join('/')}`);
    }
    return json;
  }

  async createPayment({ paymentId, reference, amountOre, description, returnUrl, cancelUrl, webhookUrl, webhookAuth }) {
    const net = Math.round(amountOre / 1.25);
    const body = {
      order: {
        items: [
          {
            reference: reference.slice(0, 128),
            name: (description ?? 'Madkastellet').slice(0, 128),
            quantity: 1,
            unit: 'stk',
            unitPrice: net,
            taxRate: VAT_RATE,
            taxAmount: amountOre - net,
            grossTotalAmount: amountOre,
            netTotalAmount: net,
          },
        ],
        amount: amountOre,
        currency: 'DKK',
        reference,
      },
      checkout: {
        integrationType: 'HostedPaymentPage',
        returnUrl,
        cancelUrl,
        termsUrl: this.termsUrl ?? returnUrl,
        merchantHandlesConsumerData: true,
        charge: false,
      },
      myReference: paymentId,
    };
    // Nets kræver en offentlig HTTPS-adresse til webhooks; uden den er tilbagevenden + verify nok (R1).
    if (webhookUrl?.startsWith('https://') && webhookAuth) {
      body.notifications = {
        webHooks: ['payment.reservation.created.v2', 'payment.cancel.created'].map((eventName) => ({
          eventName,
          url: webhookUrl,
          authorization: webhookAuth,
        })),
      };
    }
    const json = await this.request('POST', '/v1/payments', body);
    if (!json.paymentId || !json.hostedPaymentPageUrl) throw new GatewayError('Nets returnerede ikke paymentId og hostedPaymentPageUrl');
    return { gatewayPaymentId: json.paymentId, checkoutUrl: json.hostedPaymentPageUrl };
  }

  async getPayment(gatewayPaymentId) {
    const json = await this.request('GET', `/v1/payments/${encodeURIComponent(gatewayPaymentId)}`);
    const p = json.payment ?? {};
    const s = p.summary ?? {};
    const amountOre = p.orderDetails?.amount ?? 0;
    const result = {
      gatewayPaymentId,
      reference: p.orderDetails?.reference,
      amountOre,
      reservedOre: s.reservedAmount ?? 0,
      chargedOre: s.chargedAmount ?? 0,
      cancelledOre: s.cancelledAmount ?? 0,
      refundedOre: s.refundedAmount ?? 0,
      chargeId: p.charges?.[0]?.chargeId,
    };
    result.status = statusFromSummary(result);
    return result;
  }

  async charge(gatewayPaymentId, amountOre, idempotencyKey) {
    const json = await this.request(
      'POST',
      `/v1/payments/${encodeURIComponent(gatewayPaymentId)}/charges`,
      { amount: amountOre },
      { 'Idempotency-Key': idempotencyKey },
    );
    return { chargeId: json.chargeId };
  }

  async cancel(gatewayPaymentId, amountOre) {
    await this.request('POST', `/v1/payments/${encodeURIComponent(gatewayPaymentId)}/cancels`, { amount: amountOre });
  }

  async refund(gatewayPaymentId, chargeId, amountOre) {
    if (!chargeId) throw new GatewayError('Refundering kræver et chargeId');
    await this.request('POST', `/v1/charges/${encodeURIComponent(chargeId)}/refunds`, { amount: amountOre });
  }
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}
