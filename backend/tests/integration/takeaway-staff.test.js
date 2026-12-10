// Fase 2 T036: Køkkenets oversigt (FR-012, FR-019–FR-021, FR-025, SC-003, SC-004).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  MONDAY,
  createOrder,
  createPaidOrder,
  newGuest,
  pickupAt,
  setupTakeawayTest,
  verifyOrder,
} from '../helpers/takeaway.js';
import { createReconcileJob } from '../../src/modules/payments/reconcile-job.js';

let ctx;
let t;
let staff;
const paid = {};

beforeAll(async () => {
  ctx = await setupTakeawayTest();
  t = ctx.t;
  staff = (await newGuest(t, { role: 'staff' })).auth;

  const a = await newGuest(t, { name: 'Anna Andersen' });
  paid.a = await createPaidOrder(ctx, a.auth, { pickupAt: pickupAt(MONDAY, '15:30') });
  const b = await newGuest(t, { name: 'Bo Berg', guestType: 'internal', confirmedBy: 'admin' });
  paid.b = await createPaidOrder(ctx, b.auth, {
    pickupAt: pickupAt(MONDAY, '15:00'),
    lines: [{ productId: ctx.products['Dagens varme ret HUB1'], quantity: 3 }],
  });

  // Afvist, afventende og udløbet vises ikke.
  const c = await newGuest(t);
  const declined = await createOrder(ctx, c.auth);
  t.fake.setScenario(declined.paymentId, 'declined');
  await verifyOrder(t, c.auth, declined.orderId);
  await createOrder(ctx, (await newGuest(t)).auth);
  const e = await newGuest(t);
  const expired = await createOrder(ctx, e.auth);
  t.fake.setScenario(expired.paymentId, 'created');
  const now = t.clock.now();
  t.clock.set(new Date(now.getTime() + 16 * 60_000));
  await createReconcileJob({
    db: t.db,
    payments: t.services.payments,
    clock: t.clock,
    config: t.config,
    logger: t.logs.logger,
  }).runOnce();
  t.clock.set(now);
});

afterAll(async () => {
  await t?.close();
});

const overview = (query) => request(t.app).get(`/api/staff/takeaway/overview?${query}`).set(staff);

describe('GET /api/staff/takeaway/overview', () => {
  it('viser kun de betalte bestillinger, sorteret efter tidspunkt, uden mail og gæstetype', async () => {
    const res = await overview(`hubId=${ctx.hubIds.HUB1}`);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({ date: MONDAY, refreshSeconds: 10, hub: { code: 'HUB1' } });
    expect(res.body.slots.map((s) => s.timeLocal)).toEqual(['15:00', '15:30']);
    const orders = res.body.slots.flatMap((s) => s.orders);
    expect(orders).toHaveLength(2);
    expect(orders[0]).toMatchObject({
      orderNumber: paid.b.order.orderNumber,
      guestName: 'Bo Berg',
      salesPoint: 'Kantinen',
      pickupTimeLocal: '15:00',
      status: 'paid',
      statusLabel: 'Betalt',
      lines: [{ productName: 'Dagens varme ret HUB1', quantity: 3 }],
      canUndo: false,
    });
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/@|guestType|internal|external/);
  });

  it('produktionslisten er summen af de betalte bestillinger (SC-004); en ny betalt bestilling er med i næste kald', async () => {
    const res = await overview(`hubId=${ctx.hubIds.HUB1}`);
    const total = Object.fromEntries(
      res.body.production.total.map((p) => [p.productName, p.quantity]),
    );
    expect(total).toEqual({ 'Dagens varme ret HUB1': 5, Globetrotter: 1 });
    expect(res.body.production.bySlot.map((s) => s.timeLocal)).toEqual(['15:00', '15:30']);
    expect(res.body.production.bySlot[0].items).toEqual([
      expect.objectContaining({ productName: 'Dagens varme ret HUB1', quantity: 3 }),
    ]);

    await createPaidOrder(ctx, (await newGuest(t)).auth, {
      pickupAt: pickupAt(MONDAY, '16:45'),
      lines: [{ productId: ctx.products['Dagens kage'], quantity: 2 }],
    });
    const next = await overview(`hubId=${ctx.hubIds.HUB1}`);
    expect(next.body.slots.map((s) => s.timeLocal)).toEqual(['15:00', '15:30', '16:45']);
    expect(next.body.production.total.find((p) => p.productName === 'Dagens kage').quantity).toBe(
      2,
    );
  });

  it('en kommende dag viser bestillingerne til den dag', async () => {
    await createPaidOrder(ctx, (await newGuest(t)).auth, {
      pickupAt: pickupAt('2026-12-09', '16:00'),
    });
    const res = await overview(`hubId=${ctx.hubIds.HUB1}&date=2026-12-09`);
    expect(res.body.date).toBe('2026-12-09');
    expect(res.body.slots.flatMap((s) => s.orders)).toHaveLength(1);
  });

  it('en ugyldig dato → 400; ukendt hubId → 404; uden hubId → 400', async () => {
    expect((await overview(`hubId=${ctx.hubIds.HUB1}&date=9-12-2026`)).status).toBe(400);
    expect((await overview('hubId=00000000-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await overview('')).status).toBe(400);
  });

  it('en bestilling til et salgssted, hvor takeaway senere er slået fra, er stadig med', async () => {
    await t.db.query(
      `UPDATE takeaway_pickup_settings SET enabled = false WHERE sales_point_id = $1`,
      [ctx.kantine.HUB1],
    );
    const res = await overview(`hubId=${ctx.hubIds.HUB1}`);
    expect(res.body.slots.flatMap((s) => s.orders).length).toBeGreaterThanOrEqual(2);
    await t.db.query(
      `UPDATE takeaway_pickup_settings SET enabled = true WHERE sales_point_id = $1`,
      [ctx.kantine.HUB1],
    );
  });
});
