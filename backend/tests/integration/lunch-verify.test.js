// T039: Verificering, status og annullering af frokostkøb (FR-011, FR-012, FR-014, SC-003, C2, C11).
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openapi } from '../helpers/contract.js';
import { buyLunch, newGuest, setupLunchTest } from '../helpers/lunch.js';

let ctx;
let t;

beforeAll(async () => {
  ctx = await setupLunchTest();
  t = ctx.t;
});

afterAll(async () => {
  await t?.close();
});

beforeEach(() => t.fake.reset());

const verify = (auth, purchaseId) =>
  request(t.app).post(`/api/lunch/purchases/${purchaseId}/verify`).set(auth);

describe('POST /api/lunch/purchases/{id}/verify', () => {
  it('charged → confirmed og isTest = true', async () => {
    const { auth } = await newGuest(t);
    const started = await buyLunch(ctx, auth);
    t.fake.setScenario(started.paymentId, 'charged');
    const res = await verify(auth, started.purchaseId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      purchaseId: started.purchaseId,
      status: 'confirmed',
      statusLabel: 'Betalt',
      isTest: true,
      canShowReceipt: true,
    });
    expect(res.body.confirmedAt).toBeTruthy();
  });

  it.each([
    ['declined', 'Afvist', /afvist.*Prøv igen|vælg en anden/i],
    ['cancelled', 'Annulleret', /annulleret.*nyt køb/i],
  ])('%s → status og en dansk message med næste skridt', async (scenario, label, message) => {
    const { auth } = await newGuest(t);
    const started = await buyLunch(ctx, auth);
    t.fake.setScenario(started.paymentId, scenario);
    const res = await verify(auth, started.purchaseId);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe(scenario);
    expect(res.body.statusLabel).toBe(label);
    expect(res.body.message).toMatch(message);
    expect(res.body.canShowReceipt).toBe(false);
  });

  it('reserved_only uden mulighed for at trække → pending og "Afventer bekræftelse"', async () => {
    const { auth } = await newGuest(t);
    const started = await buyLunch(ctx, auth);
    t.fake.setBehaviour(started.paymentId, { scenario: 'reserved_only', chargeFails: true });
    const res = await verify(auth, started.purchaseId);
    expect(res.body).toMatchObject({ status: 'pending', statusLabel: 'Afventer bekræftelse' });
    expect(res.body.canShowReceipt).toBe(false);
  });

  it('GET /purchases/{id} viser status fra databasen', async () => {
    const { auth } = await newGuest(t);
    const started = await buyLunch(ctx, auth);
    const res = await request(t.app).get(`/api/lunch/purchases/${started.purchaseId}`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'pending',
      hub: 'HUB1',
      salesPoint: 'Kantinen',
      productName: 'Frokost',
      amountOre: 6190,
      guestType: 'external',
      method: 'card',
      channel: 'nets_test',
    });
  });

  it("API'et har intet endpoint, hvor klienten kan sætte status", () => {
    for (const [path, ops] of Object.entries(openapi.paths)) {
      for (const [method, op] of Object.entries(ops)) {
        if (!['post', 'put', 'patch'].includes(method)) continue;
        const schema = op.requestBody?.content?.['application/json']?.schema ?? {};
        const variants = schema.oneOf ?? [schema];
        for (const v of variants) {
          const props = Object.keys(v.properties ?? {});
          expect(props, `${method.toUpperCase()} ${path}`).not.toContain('status');
        }
      }
    }
  });

  it('et forsøg på at sende status i body afvises', async () => {
    const { auth } = await newGuest(t);
    const started = await buyLunch(ctx, auth);
    const res = await request(t.app)
      .post(`/api/lunch/purchases/${started.purchaseId}/verify`)
      .set(auth)
      .send({ status: 'confirmed' });
    // verify har ingen body; status fra klienten bruges aldrig
    expect(res.body.status).toBe('pending');
  });
});

describe('POST /api/lunch/purchases/{id}/cancel', () => {
  it('på en afventende betaling → cancelled, og gatewayens cancel er kaldt', async () => {
    const { auth } = await newGuest(t);
    const started = await buyLunch(ctx, auth);
    t.fake.setScenario(started.paymentId, 'reserved_only');
    const res = await request(t.app)
      .post(`/api/lunch/purchases/${started.purchaseId}/cancel`)
      .set(auth);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('cancelled');
    expect(t.fake.countCalls('cancel', started.paymentId)).toBe(1);
  });

  it('på en bekræftet betaling → 409 ALREADY_SETTLED', async () => {
    const { auth } = await newGuest(t);
    const started = await buyLunch(ctx, auth);
    t.fake.setScenario(started.paymentId, 'charged');
    await verify(auth, started.purchaseId);
    const res = await request(t.app)
      .post(`/api/lunch/purchases/${started.purchaseId}/cancel`)
      .set(auth);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ALREADY_SETTLED');
  });
});

describe('GET /api/lunch/purchases/{id}/checkout', () => {
  it('på en afventende betaling → data til betalingssiden (også ved genindlæsning)', async () => {
    const { auth } = await newGuest(t);
    const started = await buyLunch(ctx, auth);
    const res = await request(t.app)
      .get(`/api/lunch/purchases/${started.purchaseId}/checkout`)
      .set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      type: 'nets_embedded',
      purchaseId: started.purchaseId,
      netsPaymentId: started.checkout.netsPaymentId,
    });
    expect(t.fake.calls.createPayment).toHaveLength(1);
  });

  it('på en afgjort betaling → 409', async () => {
    const { auth } = await newGuest(t);
    const started = await buyLunch(ctx, auth);
    t.fake.setScenario(started.paymentId, 'declined');
    await verify(auth, started.purchaseId);
    const res = await request(t.app)
      .get(`/api/lunch/purchases/${started.purchaseId}/checkout`)
      .set(auth);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ALREADY_SETTLED');
  });
});

describe('GET /api/lunch/purchases/mine', () => {
  it('giver egne køb, nyeste først', async () => {
    const { auth } = await newGuest(t);
    const first = await buyLunch(ctx, auth);
    t.fake.setScenario(first.paymentId, 'declined');
    await verify(auth, first.purchaseId);
    const second = await buyLunch(ctx, auth);
    const res = await request(t.app).get('/api/lunch/purchases/mine').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.map((p) => p.purchaseId)).toEqual([second.purchaseId, first.purchaseId]);
  });
});
