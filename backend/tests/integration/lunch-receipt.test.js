// T061: Betalingsskærmens data (receipt) med falsk ur (FR-018, FR-019, FR-021, C3, C11).
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { dailyTheme } from '../../src/lib/daily-theme.js';
import { contractErrors } from '../helpers/contract.js';
import { buyLunch, newGuest, setupLunchTest } from '../helpers/lunch.js';

// Torsdag den 10/12-2026 kl. 10.00 dansk tid (vintertid, UTC+1)
const CONFIRMED_AT = '2026-12-10T09:00:00Z';
const LAST_SECOND = '2026-12-10T22:59:59Z'; // 23.59.59 dansk tid
const NEXT_DAY = '2026-12-10T23:00:00Z'; // 00.00.00 dansk tid den 11/12

let ctx;
let t;

beforeAll(async () => {
  ctx = await setupLunchTest({ now: CONFIRMED_AT });
  t = ctx.t;
});

afterAll(async () => {
  await t?.close();
});

beforeEach(() => {
  t.fake.reset();
  t.clock.set(CONFIRMED_AT);
});

const receipt = (auth, purchaseId) =>
  request(t.app).get(`/api/lunch/purchases/${purchaseId}/receipt`).set(auth);
const verify = (auth, purchaseId) =>
  request(t.app).post(`/api/lunch/purchases/${purchaseId}/verify`).set(auth);

/** Køber med kort og lader FakeNetsGateway svare `scenario`. */
async function cardPurchase(scenario = 'charged') {
  const guest = await newGuest(t);
  const started = await buyLunch(ctx, guest.auth);
  if (scenario !== 'pending') {
    t.fake.setScenario(started.paymentId, scenario);
    await verify(guest.auth, started.purchaseId);
  }
  return { ...guest, started };
}

/** Køber med simuleret Apple Pay, godkender med Face ID og verificerer. */
async function simulatedPurchase() {
  const guest = await newGuest(t);
  const started = await buyLunch(ctx, guest.auth, { method: 'apple_pay' });
  const simId = started.checkout.simulatedPaymentId;
  const auth = await request(t.app)
    .post(`/api/payments/simulated/${simId}/authorize`)
    .set(guest.auth)
    .send({ confirmation: 'biometric' });
  expect(auth.status).toBe(200);
  expect((await verify(guest.auth, started.purchaseId)).body.status).toBe('confirmed');
  return { ...guest, started };
}

describe('GET /api/lunch/purchases/{id}/receipt', () => {
  it('bekræftet i dag → 200 med Testbetaling, dato, ugedag, HUB, salgssted og dagens udtryk', async () => {
    const { auth, started } = await cardPurchase('charged');
    const res = await receipt(auth, started.purchaseId);
    expect(res.status).toBe(200);
    expect(contractErrors(res, 'GET', '/lunch/purchases/{purchaseId}/receipt')).toEqual([]);
    expect(res.body).toMatchObject({
      purchaseId: started.purchaseId,
      label: 'Testbetaling',
      isTest: true,
      channel: 'nets_test',
      channelLabel: null,
      serviceDate: '2026-12-10',
      weekday: 'Torsdag',
      hub: 'HUB1',
      salesPoint: 'Kantinen',
      productName: 'Frokost',
      paidAt: new Date(CONFIRMED_AT).toISOString(),
    });
    expect(res.body.theme).toEqual(dailyTheme('2026-12-10', t.config.DAILY_THEME_SECRET));
  });

  it('simuleret kanal → channelLabel = "Simuleret"', async () => {
    const { auth, started } = await simulatedPurchase();
    const res = await receipt(auth, started.purchaseId);
    expect(res.status).toBe(200);
    expect(contractErrors(res, 'GET', '/lunch/purchases/{purchaseId}/receipt')).toEqual([]);
    expect(res.body).toMatchObject({ channel: 'simulated', channelLabel: 'Simuleret' });
  });

  it('alle bekræftede betalinger samme dag har samme udtryk', async () => {
    const a = await cardPurchase('charged');
    const b = await simulatedPurchase();
    const ra = await receipt(a.auth, a.started.purchaseId);
    const rb = await receipt(b.auth, b.started.purchaseId);
    expect([ra.status, rb.status]).toEqual([200, 200]);
    expect(ra.body.theme).toBeTruthy();
    expect(ra.body.theme).toEqual(rb.body.theme);
  });

  it.each(['pending', 'declined', 'cancelled'])(
    '%s → 409 NOT_CONFIRMED uden theme',
    async (scenario) => {
      const { auth, started } = await cardPurchase(scenario);
      const res = await receipt(auth, started.purchaseId);
      expect(res.status).toBe(409);
      expect(contractErrors(res, 'GET', '/lunch/purchases/{purchaseId}/receipt')).toEqual([]);
      expect(res.body.code).toBe('NOT_CONFIRMED');
      expect(res.body.message).toBeTruthy();
      expect(res.body).not.toHaveProperty('theme');
    },
  );

  it('bekræftet kl. 10.00 og hentet kl. 23.59.59 → 200; kl. 00.00.00 næste dag → 410 RECEIPT_EXPIRED', async () => {
    const { auth, started } = await cardPurchase('charged');

    t.clock.set(LAST_SECOND);
    expect((await receipt(auth, started.purchaseId)).status).toBe(200);

    t.clock.set(NEXT_DAY);
    const res = await receipt(auth, started.purchaseId);
    expect(res.status).toBe(410);
    expect(contractErrors(res, 'GET', '/lunch/purchases/{purchaseId}/receipt')).toEqual([]);
    expect(res.body.code).toBe('RECEIPT_EXPIRED');
    expect(res.body).not.toHaveProperty('theme');
  });

  it('canShowReceipt i mine og på købet følger samme regel', async () => {
    const confirmed = await cardPurchase('charged');
    const declined = await cardPurchase('declined');

    const mine = async (auth) =>
      (await request(t.app).get('/api/lunch/purchases/mine').set(auth)).body;
    const one = async (auth, id) =>
      (await request(t.app).get(`/api/lunch/purchases/${id}`).set(auth)).body;

    t.clock.set(LAST_SECOND);
    expect((await mine(confirmed.auth))[0]).toMatchObject({
      canShowReceipt: true,
      serviceDate: '2026-12-10',
    });
    expect((await one(confirmed.auth, confirmed.started.purchaseId)).canShowReceipt).toBe(true);
    expect((await mine(declined.auth))[0]).toMatchObject({
      canShowReceipt: false,
      serviceDate: null,
    });

    t.clock.set(NEXT_DAY);
    expect((await mine(confirmed.auth))[0]).toMatchObject({
      canShowReceipt: false,
      serviceDate: '2026-12-10',
    });
    expect((await one(confirmed.auth, confirmed.started.purchaseId)).canShowReceipt).toBe(false);
  });

  it('en anden gæsts køb → 404', async () => {
    const { started } = await cardPurchase('charged');
    const other = await newGuest(t);
    const res = await receipt(other.auth, started.purchaseId);
    expect(res.status).toBe(404);
    expect(res.body).not.toHaveProperty('theme');
  });

  it('kræver login og rollen gæst', async () => {
    const { started } = await cardPurchase('charged');
    expect(
      (await request(t.app).get(`/api/lunch/purchases/${started.purchaseId}/receipt`)).status,
    ).toBe(401);
    const staff = await newGuest(t, { role: 'staff' });
    expect((await receipt(staff.auth, started.purchaseId)).status).toBe(403);
  });

  it('dagens udtryk findes kun i receipt-svaret (US2 scenarie 4)', async () => {
    const { auth, started } = await cardPurchase('charged');
    const theme = dailyTheme('2026-12-10', t.config.DAILY_THEME_SECRET);
    const responses = await Promise.all([
      request(t.app).get('/api/lunch/menu').set(auth),
      request(t.app).get('/api/lunch/purchases/mine').set(auth),
      request(t.app).get(`/api/lunch/purchases/${started.purchaseId}`).set(auth),
      verify(auth, started.purchaseId),
      request(t.app).get('/api/payments/mine').set(auth),
      request(t.app).get(`/api/payments/${started.paymentId}`).set(auth),
      request(t.app).get('/api/me').set(auth),
    ]);
    for (const res of responses) {
      expect(res.status).toBe(200);
      const text = JSON.stringify(res.body);
      expect(text).not.toMatch(/"theme"|"colorIndex"|"symbol"/);
      expect(text).not.toContain(theme.color);
    }
  });
});
