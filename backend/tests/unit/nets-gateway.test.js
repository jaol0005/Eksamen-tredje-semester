// NetsGateway mod et falsk fetch: request-formatet fra research R1, status-mapping, timeout og
// at NETS_SECRET_KEY ikke kommer med i fejl (C2, C7). Afprøves mod Nets' testmiljø i T058.
import { describe, expect, it } from 'vitest';
import { NetsGateway } from '../../src/adapters/payment-gateway/NetsGateway.js';
import { GatewayError, GatewayTimeoutError } from '../../src/http/errors.js';

const baseConfig = {
  NETS_API_URL: 'https://test.api.dibspayment.eu',
  NETS_SECRET_KEY: 'test-secret-key-xyz',
  NETS_CHECKOUT_KEY: 'test-checkout-key',
  NETS_WEBHOOK_AUTH: 'webhook-auth',
  NETS_TIMEOUT_MS: 200,
  CARD_CHECKOUT_MODE: 'embedded',
  PUBLIC_WEB_URL: 'https://demo.example.dk',
};

function fakeFetch(responses) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, ...init, body: init.body ? JSON.parse(init.body) : undefined });
    const next = responses.shift();
    if (next?.delay) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, next.delay);
        init.signal?.addEventListener('abort', () => {
          clearTimeout(timer);
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    }
    const status = next?.status ?? 200;
    // 204 må ikke have en body
    return new Response(status === 204 ? null : JSON.stringify(next?.body ?? {}), { status });
  };
  fn.calls = calls;
  return fn;
}

describe('NetsGateway', () => {
  it('createPayment sender reference, beløb i øre, DKK, indlejret checkout og webhooks', async () => {
    const fetch = fakeFetch([{ status: 201, body: { paymentId: 'nets-123' } }]);
    const gw = new NetsGateway({ config: baseConfig, fetch });
    const result = await gw.createPayment({
      paymentId: 'pay-1',
      amountOre: 6190,
      method: 'card',
      pageUrl: 'https://demo.example.dk/pay/k1',
      returnUrl: 'https://demo.example.dk/lunch/return?purchaseId=k1',
      description: 'Frokost',
    });
    const call = fetch.calls[0];
    expect(call.url).toBe('https://test.api.dibspayment.eu/v1/payments');
    expect(call.method).toBe('POST');
    expect(call.headers.Authorization).toBe('test-secret-key-xyz');
    expect(call.body.order).toMatchObject({ amount: 6190, currency: 'DKK', reference: 'pay-1' });
    expect(call.body.order.items[0]).toMatchObject({ name: 'Frokost', grossTotalAmount: 6190 });
    expect(call.body.checkout).toMatchObject({
      integrationType: 'EmbeddedCheckout',
      url: 'https://demo.example.dk/pay/k1',
      termsUrl: 'https://demo.example.dk/vilkaar',
      charge: false,
    });
    expect(call.body.notifications.webHooks[0]).toMatchObject({
      url: 'https://demo.example.dk/api/payments/webhooks/nets',
      authorization: 'webhook-auth',
    });
    expect(result).toEqual({
      gatewayPaymentId: 'nets-123',
      checkout: {
        type: 'nets_embedded',
        netsPaymentId: 'nets-123',
        netsCheckoutKey: 'test-checkout-key',
        netsCheckoutScriptUrl: 'https://test.checkout.dibspayment.eu/v1/checkout.js?v=1',
      },
    });
  });

  it('beder ikke om kontaktoplysninger: merchantHandlesConsumerData uden consumer (dataminimering)', async () => {
    const fetch = fakeFetch([{ status: 201, body: { paymentId: 'nets-1' } }]);
    const gw = new NetsGateway({ config: baseConfig, fetch });
    await gw.createPayment({
      paymentId: 'pay-1',
      amountOre: 6190,
      method: 'card',
      pageUrl: 'https://demo.example.dk/pay/k1',
      returnUrl: 'https://demo.example.dk/lunch/return?purchaseId=k1',
    });
    const { checkout } = fetch.calls[0].body;
    expect(checkout.merchantHandlesConsumerData).toBe(true);
    expect(checkout).not.toHaveProperty('consumer');
    expect(checkout).not.toHaveProperty('consumerType');
  });

  it.each([
    ['card', [{ name: 'Card', enabled: true }]],
    ['mobilepay', [{ name: 'MobilePay', enabled: true }]],
  ])(
    "tillader kun den valgte metode (%s), så Nets' Apple Pay og ekspresknapper ikke vises",
    async (method, expected) => {
      const fetch = fakeFetch([{ status: 201, body: { paymentId: 'nets-1' } }]);
      const gw = new NetsGateway({ config: baseConfig, fetch });
      await gw.createPayment({
        paymentId: 'pay-1',
        amountOre: 6190,
        method,
        pageUrl: 'https://demo.example.dk/pay/k1',
        returnUrl: 'https://demo.example.dk/lunch/return?purchaseId=k1',
      });
      const body = fetch.calls[0].body;
      expect(body.paymentMethodsConfiguration).toEqual(expected);
      expect(JSON.stringify(body)).not.toMatch(/ApplePay"\s*,\s*"enabled":\s*true/);
    },
  );

  it('afviser metoder, som Nets ikke skal håndtere (Apple Pay er altid simuleret)', async () => {
    const fetch = fakeFetch([]);
    const gw = new NetsGateway({ config: baseConfig, fetch });
    await expect(
      gw.createPayment({
        paymentId: 'pay-1',
        amountOre: 6190,
        method: 'apple_pay',
        pageUrl: 'https://demo.example.dk/pay/k1',
        returnUrl: 'https://demo.example.dk/lunch/return?purchaseId=k1',
      }),
    ).rejects.toBeInstanceOf(GatewayError);
    expect(fetch.calls).toHaveLength(0);
  });

  it('uden HTTPS sendes ingen webhooks, og hostet side bruger returnUrl', async () => {
    const fetch = fakeFetch([
      { status: 201, body: { paymentId: 'nets-9', hostedPaymentPageUrl: 'https://hosted/9' } },
    ]);
    const gw = new NetsGateway({
      config: {
        ...baseConfig,
        PUBLIC_WEB_URL: 'http://localhost:8080',
        CARD_CHECKOUT_MODE: 'hosted',
      },
      fetch,
    });
    const result = await gw.createPayment({
      paymentId: 'pay-2',
      amountOre: 3095,
      pageUrl: 'http://localhost:8080/pay/k2',
      returnUrl: 'http://localhost:8080/lunch/return?purchaseId=k2',
    });
    expect(fetch.calls[0].body.notifications).toBeUndefined();
    expect(fetch.calls[0].body.checkout).toMatchObject({
      integrationType: 'HostedPaymentPage',
      returnUrl: 'http://localhost:8080/lunch/return?purchaseId=k2',
    });
    expect(result.checkout).toEqual({
      type: 'nets_hosted',
      netsPaymentId: 'nets-9',
      hostedPaymentPageUrl: 'https://hosted/9',
    });
  });

  it.each([
    [{ reservedAmount: 6190, chargedAmount: 6190 }, 'charged'],
    [{ reservedAmount: 6190 }, 'reserved_only'],
    [{ reservedAmount: 6190, cancelledAmount: 6190 }, 'cancelled'],
    [{}, 'created'],
  ])('getPayment omsætter summary %j til %s', async (summary, outcome) => {
    const fetch = fakeFetch([
      { body: { payment: { summary, orderDetails: { reference: 'pay-1', amount: 6190 } } } },
    ]);
    const gw = new NetsGateway({ config: baseConfig, fetch });
    const result = await gw.getPayment('nets-1');
    expect(result).toMatchObject({ reference: 'pay-1', outcome });
    expect(fetch.calls[0].url).toBe('https://test.api.dibspayment.eu/v1/payments/nets-1');
  });

  it('charge sender beløbet og Idempotency-Key', async () => {
    const fetch = fakeFetch([{ status: 201, body: { chargeId: 'c1' } }]);
    const gw = new NetsGateway({ config: baseConfig, fetch });
    expect(await gw.charge('nets-1', 6190, 'pay-1')).toEqual({ chargedOre: 6190 });
    expect(fetch.calls[0].url).toBe('https://test.api.dibspayment.eu/v1/payments/nets-1/charges');
    expect(fetch.calls[0].headers['Idempotency-Key']).toBe('pay-1');
    expect(fetch.calls[0].body).toEqual({ amount: 6190 });
  });

  it('cancel annullerer kun en reservation', async () => {
    const fetch = fakeFetch([
      {
        body: { payment: { summary: { reservedAmount: 6190 }, orderDetails: { reference: 'p' } } },
      },
      { status: 204 },
    ]);
    const gw = new NetsGateway({ config: baseConfig, fetch });
    await gw.cancel('nets-1');
    expect(fetch.calls[1].url).toBe('https://test.api.dibspayment.eu/v1/payments/nets-1/cancels');
    expect(fetch.calls[1].body).toEqual({ amount: 6190 });

    const noReservation = fakeFetch([{ body: { payment: { summary: {} } } }]);
    await new NetsGateway({ config: baseConfig, fetch: noReservation }).cancel('nets-2');
    expect(noReservation.calls).toHaveLength(1);
  });

  it('timeout → GatewayTimeoutError', async () => {
    const fetch = fakeFetch([{ delay: 1000 }]);
    const gw = new NetsGateway({ config: baseConfig, fetch });
    await expect(gw.getPayment('nets-1')).rejects.toBeInstanceOf(GatewayTimeoutError);
  });

  it('fejlsvar → GatewayError uden den hemmelige nøgle', async () => {
    const fetch = fakeFetch([{ status: 400, body: { errors: { amount: ['ugyldig'] } } }]);
    const gw = new NetsGateway({ config: baseConfig, fetch });
    const err = await gw.getPayment('nets-1').catch((e) => e);
    expect(err).toBeInstanceOf(GatewayError);
    const text = `${err.message} ${err.cause?.message} ${JSON.stringify(err)}`;
    expect(text).not.toContain('test-secret-key-xyz');
  });
});
