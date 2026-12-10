// Fase 2 T018: Fejl under bekræftelsen ruller alt tilbage, og databasen afviser en betalt
// bestilling uden bekræftelse og linjer, der ikke passer med beløbet (FR-012, FR-014, C2, C9, C11, R2).
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { takeawayTestHooks } from '../../src/modules/takeaway/purpose-handler.js';
import {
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

afterEach(() => {
  takeawayTestHooks.failOnConfirmed = false;
});

afterAll(async () => {
  await t?.close();
});

describe('onConfirmed fejler', () => {
  it('ingen bekræftelse, betalingen afventer, intet nummer, tælleren er uændret; et senere verify bekræfter én gang', async () => {
    const { auth } = await newGuest(t);
    const started = await createOrder(ctx, auth);
    t.fake.setScenario(started.paymentId, 'charged');
    const counters = await countRows(t.db, 'takeaway_order_counters');

    takeawayTestHooks.failOnConfirmed = true;
    await verifyOrder(t, auth, started.orderId);

    expect(
      await countRows(t.db, 'payment_confirmations', 'payment_id = $1', [started.paymentId]),
    ).toBe(0);
    const { rows } = await t.db.query(
      `SELECT p.status, o.fulfilment_status, o.order_number
         FROM takeaway_orders o JOIN payments p ON p.id = o.payment_id WHERE o.id = $1`,
      [started.orderId],
    );
    expect(rows[0]).toEqual({ status: 'pending', fulfilment_status: null, order_number: null });
    expect(await countRows(t.db, 'takeaway_order_counters')).toBe(counters);

    takeawayTestHooks.failOnConfirmed = false;
    const res = await verifyOrder(t, auth, started.orderId);
    expect(res.body).toMatchObject({ status: 'paid', orderNumber: 'T-001' });
    expect(
      await countRows(t.db, 'payment_confirmations', 'payment_id = $1', [started.paymentId]),
    ).toBe(1);
  });
});

describe('databasens regler ved commit', () => {
  it('linjer, hvis sum ikke passer med payments.amount_ore, rulles tilbage', async () => {
    const { auth } = await newGuest(t);
    const started = await createOrder(ctx, auth);
    await expect(
      t.db.withTransaction(async (tx) => {
        await tx.query(
          `UPDATE takeaway_order_lines SET quantity = quantity + 1 WHERE order_id = $1`,
          [started.orderId],
        );
      }),
    ).rejects.toThrow(/summerer|amount/i);
    const { rows } = await t.db.query(
      `SELECT sum(quantity * unit_price_ore)::int AS s FROM takeaway_order_lines WHERE order_id = $1`,
      [started.orderId],
    );
    expect(rows[0].s).toBe(12000);
  });

  it('en betalt bestilling uden bekræftelse afvises ved commit', async () => {
    const { auth } = await newGuest(t);
    const started = await createOrder(ctx, auth);
    await expect(
      t.db.withTransaction(async (tx) => {
        await tx.query(
          `UPDATE takeaway_orders SET fulfilment_status = 'paid', order_number = 999 WHERE id = $1`,
          [started.orderId],
        );
      }),
    ).rejects.toThrow(/bekræftet betaling|confirmation/i);
    const { rows } = await t.db.query(
      `SELECT fulfilment_status FROM takeaway_orders WHERE id = $1`,
      [started.orderId],
    );
    expect(rows[0].fulfilment_status).toBeNull();
  });
});
