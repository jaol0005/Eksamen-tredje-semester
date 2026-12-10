// Fase 2 T017: Samtidige bekræftelser giver præcis én betalt bestilling og ét ordrenummer
// (FR-013, SC-002, C2, C11, R3, R4).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createReconcileJob } from '../../src/modules/payments/reconcile-job.js';
import {
  DEFAULT_NOW,
  countRows,
  createOrder,
  newGuest,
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

describe('samtidige bekræftelser', () => {
  it('10 × verify + webhook + afstemningsjob → 1 bekræftelse, 1 charge, 1 betalt bestilling, T-001', async () => {
    const { auth } = await newGuest(t);
    const started = await createOrder(ctx, auth);
    t.fake.setScenario(started.paymentId, 'reserved_only');
    // Afstemningsjobbet tager kun betalinger, der har afventet i over 20 s.
    t.clock.set(new Date(DEFAULT_NOW.getTime() + 30_000));
    const job = createReconcileJob({
      db: t.db,
      payments: t.services.payments,
      clock: t.clock,
      config: t.config,
      logger: t.logs.logger,
    });
    const webhook = () =>
      request(t.app)
        .post('/api/payments/webhooks/nets')
        .set('Authorization', t.config.NETS_WEBHOOK_AUTH)
        .send({
          id: 'evt-takeaway',
          event: 'payment.charge.created.v2',
          data: {
            paymentId: started.checkout.netsPaymentId,
            amount: { amount: 12000, currency: 'DKK' },
          },
        });

    await Promise.allSettled([
      ...Array.from({ length: 10 }, () => verifyOrder(t, auth, started.orderId)),
      webhook(),
      job.runOnce(),
    ]);

    expect(
      await countRows(t.db, 'payment_confirmations', 'payment_id = $1', [started.paymentId]),
    ).toBe(1);
    expect(t.fake.countCalls('charge', started.paymentId)).toBe(1);
    const { rows } = await t.db.query(
      `SELECT fulfilment_status, order_number FROM takeaway_orders WHERE payment_id = $1`,
      [started.paymentId],
    );
    expect(rows).toEqual([{ fulfilment_status: 'paid', order_number: 1 }]);
    expect(
      await countRows(t.db, 'takeaway_status_changes', `order_id = $1 AND to_status = 'paid'`, [
        started.orderId,
      ]),
    ).toBe(1);
    t.clock.set(DEFAULT_NOW);
  });

  it('to betalinger til samme salgssted og dag, der bekræftes samtidig, får T-001 og T-002', async () => {
    const body = {
      salesPointId: ctx.kantine.HUB2,
      lines: [{ productId: ctx.products.Sprout, quantity: 1 }],
    };
    const a = await newGuest(t);
    const b = await newGuest(t);
    const oa = await createOrder(ctx, a.auth, body);
    const ob = await createOrder(ctx, b.auth, body);
    t.fake.setScenario(oa.paymentId, 'charged');
    t.fake.setScenario(ob.paymentId, 'charged');
    const [ra, rb] = await Promise.all([
      verifyOrder(t, a.auth, oa.orderId),
      verifyOrder(t, b.auth, ob.orderId),
    ]);
    expect([ra.body.orderNumber, rb.body.orderNumber].sort()).toEqual(['T-001', 'T-002']);
  });
});
