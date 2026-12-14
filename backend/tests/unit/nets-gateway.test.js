import { describe, expect, it, vi } from 'vitest';
import { NetsGateway } from '../../src/adapters/payment-gateway/NetsGateway.js';

const settings = {
  NETS_API_URL: 'https://test.api.dibspayment.eu', NETS_API_SECRET: 'test-secret-placeholder',
  NETS_WEBHOOK_AUTH: 'a1b2c3d4e5f6g7h8', NETS_TIMEOUT_MS: 1000,
  PUBLIC_WEB_URL: 'https://demo.example.test',
};
const jsonResponse = (payload, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => payload });

describe('NetsGateway', () => {
  it('opretter EmbeddedCheckout med DKK i øre, terms og webhook URL', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ paymentId: 'nexi-payment-id', hostedPaymentPageUrl: 'https://test.checkout.dibspayment.eu/hostedpaymentpage/test' }, 201));
    const gateway = new NetsGateway({ fetchImpl, settings });
    const result = await gateway.createPayment({ reference: 'purchase-id', amountOre: 6190 });
    const [, options] = fetchImpl.mock.calls[0];
    const payload = JSON.parse(options.body);
    expect(fetchImpl.mock.calls[0][0]).toBe('https://test.api.dibspayment.eu/v1/payments');
    expect(options.headers.Authorization).toBe(settings.NETS_API_SECRET);
    expect(options.headers['Idempotency-Key']).toBe('purchase-id');
    expect(payload.order).toMatchObject({ amount: 6190, currency: 'DKK', reference: 'purchase-id' });
    expect(payload.order.items[0]).toMatchObject({ unitPrice: 4952, taxRate: 2500, taxAmount: 1238, grossTotalAmount: 6190, netTotalAmount: 4952 });
    expect(payload.checkout).toMatchObject({
      integrationType: 'EmbeddedCheckout',
      url: 'https://demo.example.test/lunch/checkout?purchaseId=purchase-id',
      termsUrl: 'https://demo.example.test/terms.html',
    });
    expect(payload.notifications.webHooks[0]).toMatchObject({
      eventName: 'payment.reservation.created.v2',
      url: 'https://demo.example.test/api/payments/webhooks/nets',
      authorization: settings.NETS_WEBHOOK_AUTH,
    });
    expect(result).toMatchObject({ gateway: 'nets_test', gatewayPaymentId: 'nexi-payment-id', status: 'pending' });
  });

  it('accepterer localhost uden webhook', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ paymentId:'test-id' }, 201));
    const gateway = new NetsGateway({ fetchImpl, settings: { ...settings, PUBLIC_WEB_URL: 'http://localhost:8080' } });
    await gateway.createPayment({ reference:'purchase-id', amountOre:3095 });
    const payload = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(payload.checkout.integrationType).toBe('EmbeddedCheckout');
    expect(payload.checkout.url).toBe('http://localhost:8080/lunch/checkout?purchaseId=purchase-id');
    expect(payload.checkout.returnUrl).toBeUndefined();
    expect(payload.notifications).toBeUndefined();
  });
  it('bruger HostedPaymentPage for den allowlistede LAN-origin i development Sandbox', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ paymentId:'test-id',hostedPaymentPageUrl:'https://test.checkout.dibspayment.eu/hostedpaymentpage/test' }, 201));
    const gateway = new NetsGateway({ fetchImpl, settings: {
      ...settings, PUBLIC_WEB_URL: 'http://localhost:8080',
      WEB_ORIGINS: ['http://localhost:8080', 'http://192.168.0.38:8080'], isInsecureLanDemo: true,
      LAN_WEB_HOST: '192.168.0.38',
    } });
    const result = await gateway.createPayment({ reference:'purchase-id', amountOre:3095, purpose:'takeaway', webOrigin:'http://192.168.0.38:8080' });
    const payload = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(payload.checkout).toMatchObject({
      integrationType:'HostedPaymentPage',
      returnUrl:'http://192.168.0.38:8080/takeaway/return?purchaseId=purchase-id',
      cancelUrl:'http://192.168.0.38:8080/takeaway/return?purchaseId=purchase-id&checkoutCancelled=1',
    });
    expect(payload.checkout.url).toBeUndefined();
    expect(payload.checkout.termsUrl).toBe('http://192.168.0.38:8080/terms.html');
    expect(payload.notifications).toBeUndefined();
    expect(result).toMatchObject({checkoutMode:'hosted',checkoutUrl:'https://test.checkout.dibspayment.eu/hostedpaymentpage/test'});
  });
  it('afviser en checkout-origin, der ikke findes i den eksplicitte allowlist', async () => {
    const fetchImpl = vi.fn();
    const gateway = new NetsGateway({ fetchImpl, settings: {
      ...settings, PUBLIC_WEB_URL:'http://localhost:8080', WEB_ORIGINS:['http://localhost:8080'], isInsecureLanDemo:true,
      LAN_WEB_HOST: '192.168.0.38',
    } });
    await expect(gateway.createPayment({reference:'purchase-id',amountOre:3095,webOrigin:'http://192.168.0.38:8080'})).rejects.toMatchObject({code:'NETS_ORIGIN_NOT_ALLOWED'});
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it('afviser LAN-HTTP, når udviklingsflaget ikke er sat', async () => {
    const fetchImpl = vi.fn();
    const gateway = new NetsGateway({ fetchImpl, settings: { ...settings, PUBLIC_WEB_URL: 'http://192.168.0.38:8080', LAN_WEB_HOST: '192.168.0.38' } });
    await expect(gateway.createPayment({ reference:'purchase-id', amountOre:3095 })).rejects.toMatchObject({ code:'NETS_HTTPS_REQUIRED' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it('aflæser reservation og annullering fra Nets summary uden statusfelt', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ payment: { paymentId:'test-id', orderDetails:{ amount:3095, currency:'DKK', reference:'purchase-id' }, summary:{ reservedAmount:3095 } } }));
    const gateway = new NetsGateway({ fetchImpl, settings });
    expect(await gateway.getPayment('test-id')).toMatchObject({ status:'reserved', amountOre:3095, currency:'DKK', reference:'purchase-id' });
    fetchImpl.mockResolvedValueOnce(jsonResponse({ payment: { paymentId:'test-id', orderDetails:{ amount:3095, currency:'DKK', reference:'purchase-id' }, summary:{ cancelledAmount:3095 } } }));
    expect(await gateway.getPayment('test-id')).toMatchObject({ status:'cancelled' });
  });
  it('aflæser udløb fra Nets checkout uden at gætte på afvisning', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ payment:{ paymentId:'test-id', orderDetails:{ amount:3095, currency:'DKK', reference:'purchase-id' }, summary:{}, checkout:{ expiresAt:'2000-01-01T00:00:00Z' } } }));
    expect(await new NetsGateway({ fetchImpl, settings }).getPayment('test-id')).toMatchObject({ status:'expired' });
  });
  it('afviser HTTP uden for localhost før et netværkskald', async () => {
    const fetchImpl = vi.fn();
    const gateway = new NetsGateway({ fetchImpl, settings: { ...settings, PUBLIC_WEB_URL: 'http://example.test:8080' } });
    await expect(gateway.createPayment({ reference: 'purchase-id', amountOre: 3095 })).rejects.toMatchObject({ code: 'NETS_HTTPS_REQUIRED' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    ['reserved', 'reserved'], ['charged', 'charged'], ['declined', 'declined'], ['cancelled', 'cancelled'], ['pending', 'pending'],
  ])('normaliserer Nets status %s', async (rawStatus, status) => {
    const fetchImpl = vi.fn(async () => jsonResponse({
      paymentId: 'nexi-payment-id', payment: {
        status: rawStatus, order: { amount: 3095, currency: 'DKK', reference: 'purchase-id' },
        summary: { reservedAmount: rawStatus === 'reserved' ? 3095 : 0, chargedAmount: rawStatus === 'charged' ? 3095 : 0 },
      },
    }));
    const gateway = new NetsGateway({ fetchImpl, settings });
    await expect(gateway.getPayment('nexi-payment-id')).resolves.toMatchObject({
      gatewayPaymentId: 'nexi-payment-id', status, reference: 'purchase-id', amountOre: 3095, currency: 'DKK',
    });
    expect(fetchImpl.mock.calls[0][0]).toBe('https://test.api.dibspayment.eu/v1/payments/nexi-payment-id');
  });
});
