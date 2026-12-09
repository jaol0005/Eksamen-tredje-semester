// T037: Svarene fra frokost- og betalings-endpoints valideres mod backend/openapi.yaml (C8).
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { assertMatchesContract } from '../helpers/contract.js';
import { buyLunch, newGuest, postPurchase, setupLunchTest } from '../helpers/lunch.js';

let ctx;
let t;
let guest;
let other;

beforeAll(async () => {
  ctx = await setupLunchTest();
  t = ctx.t;
  guest = await newGuest(t);
  other = await newGuest(t);
});

afterAll(async () => {
  await t?.close();
});

const check = (res, method, path) => assertMatchesContract(res, method, path);
const P = '/lunch/purchases/{purchaseId}';
const S = '/payments/simulated/{simulatedPaymentId}';

describe('frokost', () => {
  it('GET /lunch/menu: 200, 400, 401', async () => {
    check(await request(t.app).get('/api/lunch/menu').set(guest.auth), 'get', '/lunch/menu');
    check(
      await request(t.app).get('/api/lunch/menu').query({ hubId: 'x' }).set(guest.auth),
      'get',
      '/lunch/menu',
    );
    check(await request(t.app).get('/api/lunch/menu'), 'get', '/lunch/menu');
  });

  it('POST /lunch/purchases: 201, 200, 400, 401, 404, 409', async () => {
    const body = { salesPointId: ctx.salesPointId, productId: ctx.lunchId, method: 'card' };
    const key = randomUUID();
    const created = await postPurchase(t, guest.auth, body, key);
    check(created, 'post', '/lunch/purchases');
    check(await postPurchase(t, guest.auth, body, key), 'post', '/lunch/purchases');
    check(await postPurchase(t, guest.auth, body), 'post', '/lunch/purchases'); // 409 PAYMENT_PENDING
    check(await postPurchase(t, other.auth, { ...body, price: 1 }), 'post', '/lunch/purchases');
    check(
      await postPurchase(t, other.auth, { ...body, salesPointId: randomUUID() }),
      'post',
      '/lunch/purchases',
    );
    check(await request(t.app).post('/api/lunch/purchases').send(body), 'post', '/lunch/purchases');
    // ryd op, så gæsten kan købe igen
    await request(t.app)
      .post(`/api/lunch/purchases/${created.body.purchaseId}/cancel`)
      .set(guest.auth);
  });

  it('GET mine, GET {id}, verify, checkout og cancel: 200, 404, 409', async () => {
    const started = await buyLunch(ctx, guest.auth);
    const id = started.purchaseId;
    check(
      await request(t.app).get('/api/lunch/purchases/mine').set(guest.auth),
      'get',
      '/lunch/purchases/mine',
    );
    check(await request(t.app).get(`/api/lunch/purchases/${id}`).set(guest.auth), 'get', P);
    check(await request(t.app).get(`/api/lunch/purchases/${id}`).set(other.auth), 'get', P);
    check(
      await request(t.app).get(`/api/lunch/purchases/${id}/checkout`).set(guest.auth),
      'get',
      `${P}/checkout`,
    );
    check(
      await request(t.app).post(`/api/lunch/purchases/${id}/verify`).set(guest.auth),
      'post',
      `${P}/verify`,
    );
    check(
      await request(t.app).post(`/api/lunch/purchases/${id}/cancel`).set(guest.auth),
      'post',
      `${P}/cancel`,
    );
    check(
      await request(t.app).post(`/api/lunch/purchases/${id}/cancel`).set(guest.auth),
      'post',
      `${P}/cancel`,
    );
    check(
      await request(t.app).get(`/api/lunch/purchases/${id}/checkout`).set(guest.auth),
      'get',
      `${P}/checkout`,
    );
  });
});

describe('betalinger', () => {
  it('GET /payments/mine og /payments/{id}: 200, 401, 404', async () => {
    const started = await buyLunch(ctx, other.auth);
    check(await request(t.app).get('/api/payments/mine').set(other.auth), 'get', '/payments/mine');
    check(await request(t.app).get('/api/payments/mine'), 'get', '/payments/mine');
    check(
      await request(t.app).get(`/api/payments/${started.paymentId}`).set(other.auth),
      'get',
      '/payments/{paymentId}',
    );
    check(
      await request(t.app).get(`/api/payments/${started.paymentId}`).set(guest.auth),
      'get',
      '/payments/{paymentId}',
    );
    await request(t.app).post(`/api/lunch/purchases/${started.purchaseId}/cancel`).set(other.auth);
  });

  it('simuleret gateway: GET, authorize og decline: 200, 400, 404, 409', async () => {
    const started = await buyLunch(ctx, guest.auth, { method: 'apple_pay' });
    const sim = started.checkout.simulatedPaymentId;
    check(await request(t.app).get(`/api/payments/simulated/${sim}`).set(guest.auth), 'get', S);
    check(await request(t.app).get(`/api/payments/simulated/${sim}`).set(other.auth), 'get', S);
    check(
      await request(t.app)
        .post(`/api/payments/simulated/${sim}/authorize`)
        .set(guest.auth)
        .send({}),
      'post',
      `${S}/authorize`,
    );
    check(
      await request(t.app)
        .post(`/api/payments/simulated/${sim}/authorize`)
        .set(guest.auth)
        .send({ confirmation: 'double_tap' }),
      'post',
      `${S}/authorize`,
    );
    check(
      await request(t.app).post(`/api/payments/simulated/${sim}/decline`).set(guest.auth),
      'post',
      `${S}/decline`,
    );
    // Allerede afgjort → 409 ALREADY_SETTLED
    check(
      await request(t.app).post(`/api/payments/simulated/${sim}/decline`).set(guest.auth),
      'post',
      `${S}/decline`,
    );
    check(
      await request(t.app)
        .post(`/api/payments/simulated/${sim}/authorize`)
        .set(guest.auth)
        .send({ confirmation: 'biometric' }),
      'post',
      `${S}/authorize`,
    );
  });
});

describe('telefon-link (simuleret Apple Pay)', () => {
  it('GET, authorize og decline via linket: 200, 400, 404, 409, 410', async () => {
    const g = await newGuest(t);
    const started = await buyLunch(ctx, g.auth, { method: 'apple_pay' });
    const sim = started.checkout.simulatedPaymentId;
    const screen = await request(t.app).get(`/api/payments/simulated/${sim}`).set(g.auth);
    check(screen, 'get', S);
    const token = new URL(screen.body.approvalUrl).pathname.split('/').pop();
    const L = '/payments/simulated/link/{linkToken}';
    check(await request(t.app).get(`/api/payments/simulated/link/${token}`), 'get', L);
    check(await request(t.app).get('/api/payments/simulated/link/ugyldigt'), 'get', L);
    check(
      await request(t.app).post(`/api/payments/simulated/link/${token}/authorize`).send({}),
      'post',
      `${L}/authorize`,
    );
    check(
      await request(t.app)
        .post(`/api/payments/simulated/link/${token}/authorize`)
        .send({ confirmation: 'biometric' }),
      'post',
      `${L}/authorize`,
    );
    check(
      await request(t.app).post(`/api/payments/simulated/link/${token}/decline`),
      'post',
      `${L}/decline`,
    );
    t.clock.advance(16 * 60_000);
    try {
      check(await request(t.app).get(`/api/payments/simulated/link/${token}`), 'get', L);
    } finally {
      t.clock.reset();
    }
  });
});
