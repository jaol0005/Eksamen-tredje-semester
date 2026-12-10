// Fase 2 T044: Udlevering til og med 23.59.59 og "Ikke afhentet"-jobbet (FR-023, GAP G4, R6).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createNotCollectedJob } from '../../src/modules/takeaway/not-collected-job.js';
import {
  DEFAULT_NOW,
  MONDAY,
  createPaidOrder,
  newGuest,
  pickupAt,
  setClockDanish,
  setupTakeawayTest,
} from '../helpers/takeaway.js';

let ctx;
let t;
let staff;

beforeAll(async () => {
  ctx = await setupTakeawayTest();
  t = ctx.t;
  staff = await newGuest(t, { role: 'staff' });
});

afterAll(async () => {
  await t?.close();
});

const act = (orderId, action) =>
  request(t.app).post(`/api/staff/takeaway/orders/${orderId}/${action}`).set(staff.auth);
const job = () => createNotCollectedJob({ db: t.db, clock: t.clock, logger: t.logs.logger });
const status = async (id) =>
  (await t.db.query(`SELECT fulfilment_status FROM takeaway_orders WHERE id = $1`, [id])).rows[0]
    .fulfilment_status;

describe('udlevering på afhentningsdagen', () => {
  it('kl. 23.59.59 → 200 (også efter afhentningstidsrummet); kl. 00.00.00 → 409 PICKUP_DAY_OVER', async () => {
    t.clock.set(DEFAULT_NOW);
    const a = await createPaidOrder(ctx, (await newGuest(t)).auth);
    const b = await createPaidOrder(ctx, (await newGuest(t)).auth);
    t.clock.set(new Date(new Date(pickupAt('2026-12-08', '00:00')).getTime() - 1000));
    expect((await act(a.started.orderId, 'collect')).status).toBe(200);
    setClockDanish(t, '2026-12-08', '00:00');
    const res = await act(b.started.orderId, 'collect');
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PICKUP_DAY_OVER');
  });
});

describe('runOnce', () => {
  it('sætter paid og ready fra i går til not_collected med en hændelse fra systemet; rører ikke collected eller dagens', async () => {
    setClockDanish(t, MONDAY, '10:00');
    const paid = await createPaidOrder(ctx, (await newGuest(t)).auth, {
      salesPointId: ctx.kantine.HUB2,
      lines: [{ productId: ctx.products.Sprout, quantity: 1 }],
    });
    const ready = await createPaidOrder(ctx, (await newGuest(t)).auth, {
      salesPointId: ctx.kantine.HUB2,
      lines: [{ productId: ctx.products.Sprout, quantity: 1 }],
    });
    const collected = await createPaidOrder(ctx, (await newGuest(t)).auth, {
      salesPointId: ctx.kantine.HUB2,
      lines: [{ productId: ctx.products.Sprout, quantity: 1 }],
    });
    const tomorrow = await createPaidOrder(ctx, (await newGuest(t)).auth, {
      salesPointId: ctx.kantine.HUB2,
      pickupAt: pickupAt('2026-12-08', '15:00'),
      lines: [{ productId: ctx.products.Sprout, quantity: 1 }],
    });
    await act(ready.started.orderId, 'ready');
    await act(collected.started.orderId, 'collect');

    setClockDanish(t, '2026-12-08', '00:05');
    const [r1, r2] = await Promise.all([job().runOnce(), job().runOnce()]);
    expect([r1.skipped, r2.skipped].filter(Boolean).length).toBeLessThanOrEqual(1);

    expect(await status(paid.started.orderId)).toBe('not_collected');
    expect(await status(ready.started.orderId)).toBe('not_collected');
    expect(await status(collected.started.orderId)).toBe('collected');
    expect(await status(tomorrow.started.orderId)).toBe('paid');

    // Også den ikke udleverede bestilling fra testen ovenfor (HUB1) bliver Ikke afhentet.
    const { rows } = await t.db.query(
      `SELECT order_id, actor, from_status FROM takeaway_status_changes WHERE to_status = 'not_collected'`,
    );
    const ids = rows.map((r) => r.order_id);
    expect(ids).toEqual(expect.arrayContaining([paid.started.orderId, ready.started.orderId]));
    expect(ids).not.toContain(collected.started.orderId);
    expect(ids).not.toContain(tomorrow.started.orderId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(rows.every((r) => r.actor === 'system')).toBe(true);
    expect(rows.find((r) => r.order_id === ready.started.orderId).from_status).toBe('ready');

    // Ikke afhentet kan ikke fortrydes eller udleveres.
    expect((await act(paid.started.orderId, 'undo')).status).toBe(409);
  });
});
