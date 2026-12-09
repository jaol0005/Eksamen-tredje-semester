// Testgatewayens betalingsside (PAYMENT_GATEWAY=fake): én simuleret side pr. betalingsmetode.
// Siden er tydeligt mærket som testbetaling, og felterne til kort og telefonnummer sendes aldrig
// til vores server (C7, FR-010).
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { buyLunch } from './lunch-helpers.js';

const ctx = createTestContext({ PAYMENT_GATEWAY: 'fake' });
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

async function checkoutPage(method) {
  const { gatewayPaymentId } = await buyLunch(ctx, USERS.external, { outcome: 'pending', verify: false, body: { method } });
  const res = await ctx.api().get(`/api/fake-gateway/checkout/${gatewayPaymentId}`);
  expect(res.status).toBe(200);
  expect(res.type).toBe('text/html');
  return { html: res.text, gatewayPaymentId };
}

/** Alle <input>-felter på siden (uden for forms med name er de aldrig en del af en POST). */
const namedInputs = (html) => [...html.matchAll(/<input[^>]*>/g)].map((m) => m[0]).filter((tag) => /\sname=/.test(tag));

describe('testgatewayens betalingsside', () => {
  it('kort: klassisk kortformular, mærket som testbetaling, uden at kortdata sendes', async () => {
    const { html } = await checkoutPage('card');
    expect(html).toContain('Testbetaling');
    expect(html).toContain('61,90');
    expect(html).toMatch(/Kortnummer/);
    expect(html).toMatch(/Udløb/);
    expect(html).toMatch(/CVC/);
    expect(html).toMatch(/Skriv ikke et rigtigt kort/);
    expect(namedInputs(html)).toEqual([]);
  });

  it('MobilePay: simuleret telefon, hvor gæsten taster sit telefonnummer, uden at nummeret sendes', async () => {
    const { html } = await checkoutPage('mobilepay');
    expect(html).toContain('Testbetaling');
    expect(html).toMatch(/class="phone mobilepay"/);
    expect(html).toMatch(/Telefonnummer/);
    expect(html).toMatch(/Simuleret/);
    expect(namedInputs(html)).toEqual([]);
  });

  it('Apple Pay: simuleret telefon med betalingsarket', async () => {
    const { html } = await checkoutPage('apple_pay');
    expect(html).toContain('Testbetaling');
    expect(html).toMatch(/class="phone applepay"/);
    expect(html).toMatch(/Betal med sideknappen|Bekræft med Face ID/);
    expect(html).toMatch(/Simuleret/);
    expect(namedInputs(html)).toEqual([]);
  });

  it.each(['card', 'mobilepay', 'apple_pay'])('%s: godkend, afvis og annullér virker stadig', async (method) => {
    const { html, gatewayPaymentId } = await checkoutPage(method);
    for (const action of ['approve', 'decline', 'cancel']) expect(html).toContain(`${gatewayPaymentId}/${action}`);
    const res = await ctx.api().post(`/api/fake-gateway/checkout/${gatewayPaymentId}/approve`);
    expect(res.status).toBe(303);
    expect(ctx.gateway.payments.get(gatewayPaymentId).outcome).toBe('approved');
  });
});
