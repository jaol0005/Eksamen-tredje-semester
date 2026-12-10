// Fase 2 T016: Verificering, ordrebekræftelse, annullering og udløb
// (FR-011, FR-012, FR-015–FR-017, SC-002, C2).
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createReconcileJob } from '../../src/modules/payments/reconcile-job.js';
import {
  DEFAULT_NOW,
  MONDAY,
  createOrder,
  createPaidOrder,
  newGuest,
  pickupAt,
  setupTakeawayTest,
  verifyOrder,
} from '../helpers/takeaway.js';

let ctx;
let t;

beforeAll(async () => {
  ctx = await setupTakeawayTest();
  t = ctx.t;
});

afterAll(async () => {
  await t?.close();
});

beforeEach(() => {
  t.fake.reset();
  t.clock.set(DEFAULT_NOW);
});

const getOrder = (auth, id) => request(t.app).get(`/api/takeaway/orders/${id}`).set(auth);

describe('før og efter verify', () => {
  it('før verify: awaiting_payment, ingen bekræftelse og intet nummer', async () => {
    const { auth } = await newGuest(t);
    const started = await createOrder(ctx, auth);
    const res = await getOrder(auth, started.orderId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'awaiting_payment',
      statusLabel: 'Afventer betaling',
      paymentStatus: 'pending',
      canShowConfirmation: false,
      orderNumber: null,
      isTest: true,
      label: 'Testbetaling',
    });
  });

  it('charged → paid med T-nummer, retter, beløb, sted og tid og én hændelse NULL → paid fra systemet', async () => {
    const { auth } = await newGuest(t);
    const started = await createOrder(ctx, auth, { pickupAt: pickupAt(MONDAY, '16:00') });
    t.fake.setScenario(started.paymentId, 'charged');
    const res = await verifyOrder(t, auth, started.orderId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'paid',
      statusLabel: 'Betalt',
      canShowConfirmation: true,
      label: 'Testbetaling',
      amountOre: 12000,
      hub: 'HUB1',
      salesPoint: 'Kantinen',
      pickupDate: MONDAY,
      pickupTimeLocal: '16:00',
      channel: 'nets_test',
      channelLabel: null,
    });
    expect(res.body.orderNumber).toMatch(/^T-\d{3}$/);
    expect(res.body.lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          productName: 'Dagens varme ret HUB1',
          quantity: 2,
          amountOre: 8000,
        }),
        expect.objectContaining({ productName: 'Globetrotter', quantity: 1, unitPriceOre: 4000 }),
      ]),
    );
    const { rows } = await t.db.query(
      `SELECT from_status, to_status, actor, actor_user_id FROM takeaway_status_changes WHERE order_id = $1`,
      [started.orderId],
    );
    expect(rows).toEqual([
      { from_status: null, to_status: 'paid', actor: 'system', actor_user_id: null },
    ]);
  });

  it('ordrenumrene er fortløbende pr. salgssted og dag og starter ved T-001', async () => {
    const a = await createPaidOrder(ctx, (await newGuest(t)).auth, {
      salesPointId: ctx.kantine.HUB3,
      lines: [{ productId: ctx.products['Dagens kage'], quantity: 1 }],
    });
    const b = await createPaidOrder(ctx, (await newGuest(t)).auth, {
      salesPointId: ctx.kantine.HUB3,
      lines: [{ productId: ctx.products['Dagens kage'], quantity: 1 }],
    });
    expect([a.order.orderNumber, b.order.orderNumber]).toEqual(['T-001', 'T-002']);
  });

  it('reserved_only → ét charge og derefter paid', async () => {
    const { auth } = await newGuest(t);
    const started = await createOrder(ctx, auth);
    t.fake.setScenario(started.paymentId, 'reserved_only');
    const res = await verifyOrder(t, auth, started.orderId);
    expect(res.body.status).toBe('paid');
    expect(t.fake.countCalls('charge', started.paymentId)).toBe(1);
  });

  it.each(['declined', 'cancelled'])(
    '%s → failed med en dansk besked og intet nummer',
    async (scenario) => {
      const { auth } = await newGuest(t);
      const started = await createOrder(ctx, auth);
      t.fake.setScenario(started.paymentId, scenario);
      const res = await verifyOrder(t, auth, started.orderId);
      expect(res.body).toMatchObject({
        status: 'failed',
        statusLabel: 'Ikke gennemført',
        orderNumber: null,
        canShowConfirmation: false,
      });
      expect(res.body.message).toMatch(scenario === 'declined' ? /Prøv igen/ : /annulleret/i);
    },
  );

  it('afstemningsjobbet sætter en betaling, der har afventet i 15 minutter, til expired, og bestillingen er failed', async () => {
    const { auth } = await newGuest(t);
    const started = await createOrder(ctx, auth);
    t.fake.setScenario(started.paymentId, 'created');
    t.clock.set(new Date(DEFAULT_NOW.getTime() + 16 * 60 * 1000));
    const job = createReconcileJob({
      db: t.db,
      payments: t.services.payments,
      clock: t.clock,
      config: t.config,
      logger: t.logs.logger,
    });
    await job.runOnce();
    const res = await getOrder(auth, started.orderId);
    expect(res.body).toMatchObject({ status: 'failed', paymentStatus: 'expired' });
    expect(res.body.message).toMatch(/ikke gennemført i tide\. Bestil igen/);
  });
});

describe('annullering', () => {
  it('cancel på en afventende betaling → failed; på en betalt → 409 ALREADY_SETTLED', async () => {
    const guest = await newGuest(t);
    const started = await createOrder(ctx, guest.auth);
    const res = await request(t.app)
      .post(`/api/takeaway/orders/${started.orderId}/cancel`)
      .set(guest.auth);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('failed');
    expect(t.fake.countCalls('cancel', started.paymentId)).toBe(1);

    const other = await newGuest(t);
    const paid = await createPaidOrder(ctx, other.auth);
    const again = await request(t.app)
      .post(`/api/takeaway/orders/${paid.started.orderId}/cancel`)
      .set(other.auth);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('ALREADY_SETTLED');
  });
});

describe('simuleret betaling og checkout', () => {
  it.each([
    ['mobilepay', { phoneNumber: '12345678', swipeConfirmed: true }],
    ['apple_pay', { confirmation: 'biometric' }],
  ])('%s → channel simulated og channelLabel "Simuleret"', async (method, body) => {
    const { auth } = await newGuest(t);
    const started = await createOrder(ctx, auth, { method });
    expect(started.channel).toBe('simulated');
    expect(started.checkout).toMatchObject({
      type: 'simulated',
      purchaseId: started.orderId,
      returnUrl: `${t.config.PUBLIC_WEB_URL}/takeaway/return?orderId=${started.orderId}`,
    });
    const sim = await request(t.app)
      .get(`/api/payments/simulated/${started.checkout.simulatedPaymentId}`)
      .set(auth);
    expect(sim.body).toMatchObject({ purchaseId: started.orderId });
    await request(t.app)
      .post(`/api/payments/simulated/${started.checkout.simulatedPaymentId}/authorize`)
      .set(auth)
      .send(body);
    const res = await verifyOrder(t, auth, started.orderId);
    expect(res.body).toMatchObject({
      status: 'paid',
      channel: 'simulated',
      channelLabel: 'Simuleret',
    });
  });

  it('GET checkout giver kortets data, mens betalingen afventer, og 409 bagefter', async () => {
    const { auth } = await newGuest(t);
    const started = await createOrder(ctx, auth);
    const res = await request(t.app)
      .get(`/api/takeaway/orders/${started.orderId}/checkout`)
      .set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      type: 'nets_embedded',
      purchaseId: started.orderId,
      amountOre: 12000,
    });
    t.fake.setScenario(started.paymentId, 'charged');
    await verifyOrder(t, auth, started.orderId);
    const after = await request(t.app)
      .get(`/api/takeaway/orders/${started.orderId}/checkout`)
      .set(auth);
    expect(after.status).toBe(409);
  });
});

describe('GET /api/takeaway/orders/mine', () => {
  it('viser kommende bestillinger først, derefter tidligere', async () => {
    const { auth } = await newGuest(t);
    const tomorrow = await createPaidOrder(ctx, auth, {
      pickupAt: pickupAt('2026-12-08', '16:00'),
    });
    const today = await createPaidOrder(ctx, auth, { pickupAt: pickupAt(MONDAY, '15:30') });
    // Gårsdagens bestilling oprettes ved at flytte uret tilbage.
    t.clock.set(new Date(pickupAt('2026-12-04', '10:00')));
    const past = await createPaidOrder(ctx, auth, { pickupAt: pickupAt('2026-12-04', '15:00') });
    t.clock.set(DEFAULT_NOW);

    const res = await request(t.app).get('/api/takeaway/orders/mine').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.map((o) => o.orderId)).toEqual([
      today.started.orderId,
      tomorrow.started.orderId,
      past.started.orderId,
    ]);
  });
});
