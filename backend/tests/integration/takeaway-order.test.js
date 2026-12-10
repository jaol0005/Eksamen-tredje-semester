// Fase 2 T015: Afhentningsvalg, menu og oprettelse af en takeaway-bestilling
// (FR-003–FR-007, FR-010, FR-013, SC-008, R3, R14).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buyLunch } from '../helpers/lunch.js';
import {
  MONDAY,
  countRows,
  createOrder,
  defaultOrder,
  newGuest,
  pickupAt,
  postOrder,
  setupTakeawayTest,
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

const payments = (userId) => countRows(t.db, 'payments', 'user_id = $1', [userId]);

describe('GET /api/takeaway/pickup-options', () => {
  it('kun salgssteder med takeaway slået til, standard-HUB først og det første ledige tidspunkt forvalgt', async () => {
    const { auth } = await newGuest(t, { defaultHubId: ctx.hubIds.HUB2 });
    const res = await request(t.app).get('/api/takeaway/pickup-options').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.hubs.map((h) => h.hub.code)).toEqual(['HUB2', 'HUB1', 'HUB3']);
    const hub1 = res.body.hubs.find((h) => h.hub.code === 'HUB1');
    expect(hub1.salesPoints.map((s) => s.salesPoint.name)).toEqual(['Kantinen']);
    const day = res.body.hubs[0].salesPoints[0].days[0];
    expect(day).toMatchObject({ date: MONDAY, weekday: 'Mandag' });
    expect(day.slots).toHaveLength(8);
    expect(day.slots[0]).toEqual({ pickupAt: pickupAt(MONDAY, '15:00'), timeLocal: '15:00' });
    expect(res.body.preselected).toEqual({
      salesPointId: ctx.kantine.HUB2,
      pickupDate: MONDAY,
      pickupAt: pickupAt(MONDAY, '15:00'),
    });
  });

  it('hubId vælger en anden HUB som forvalg', async () => {
    const { auth } = await newGuest(t);
    const res = await request(t.app)
      .get(`/api/takeaway/pickup-options?hubId=${ctx.hubIds.HUB3}`)
      .set(auth);
    expect(res.body.hubs[0].hub.code).toBe('HUB3');
    expect(res.body.preselected.salesPointId).toBe(ctx.kantine.HUB3);
  });
});

describe('GET /api/takeaway/menu', () => {
  it('viser salgsstedets aktive retter med serverens pris, metoder og maxQuantity', async () => {
    const { auth } = await newGuest(t);
    const res = await request(t.app)
      .get(`/api/takeaway/menu?salesPointId=${ctx.kantine.HUB1}&pickupDate=${MONDAY}`)
      .set(auth);
    expect(res.status).toBe(200);
    expect(res.body.salesPoint.id).toBe(ctx.kantine.HUB1);
    expect(res.body.maxQuantity).toBe(20);
    expect(res.body.items.map((i) => i.name).sort()).toEqual(
      [
        'Dagens kage',
        'Dagens varme ret HUB1',
        'Dagens vegetarret HUB1',
        'Globetrotter',
        'Homebound',
        'Sprout',
      ].sort(),
    );
    expect(res.body.items.every((i) => i.priceOre === 4000 && i.available)).toBe(true);
    expect(res.body.paymentMethods.map((m) => m.label)).toEqual([
      'Kort',
      'MobilePay (simuleret)',
      'Apple Pay (simuleret)',
    ]);
  });

  it('uden parametre bruges forvalget; en deaktiveret ret er ikke med', async () => {
    const { auth } = await newGuest(t);
    await t.db.query(`UPDATE products SET active = false WHERE id = $1`, [ctx.products.Homebound]);
    const res = await request(t.app).get('/api/takeaway/menu').set(auth);
    expect(res.body.pickupDate).toBe(MONDAY);
    expect(res.body.items.map((i) => i.name)).not.toContain('Homebound');
    await t.db.query(`UPDATE products SET active = true WHERE id = $1`, [ctx.products.Homebound]);
  });

  it('et salgssted uden takeaway → 404', async () => {
    const { auth } = await newGuest(t);
    const res = await request(t.app).get(`/api/takeaway/menu?salesPointId=${ctx.kayis}`).set(auth);
    expect(res.status).toBe(404);
  });
});

describe('POST /api/takeaway/orders', () => {
  it('201 med én afventende betaling, en bestilling uden status og linjer med låst stykpris', async () => {
    const { auth, user } = await newGuest(t);
    const res = await postOrder(t, auth, defaultOrder(ctx));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ amountOre: 12000, method: 'card', channel: 'nets_test' });

    const { rows: pay } = await t.db.query(
      `SELECT status, purpose, amount_ore, guest_type, sales_point_id FROM payments WHERE user_id = $1`,
      [user.id],
    );
    expect(pay).toEqual([
      {
        status: 'pending',
        purpose: 'takeaway',
        amount_ore: 12000,
        guest_type: 'external',
        sales_point_id: ctx.kantine.HUB1,
      },
    ]);
    const { rows: order } = await t.db.query(
      `SELECT fulfilment_status, order_number, pickup_date::text AS pickup_date FROM takeaway_orders WHERE id = $1`,
      [res.body.orderId],
    );
    expect(order).toEqual([{ fulfilment_status: null, order_number: null, pickup_date: MONDAY }]);
    const { rows: lines } = await t.db.query(
      `SELECT quantity, unit_price_ore FROM takeaway_order_lines WHERE order_id = $1 ORDER BY quantity`,
      [res.body.orderId],
    );
    expect(lines).toEqual([
      { quantity: 1, unit_price_ore: 4000 },
      { quantity: 2, unit_price_ore: 4000 },
    ]);
  });

  it('samme Idempotency-Key → 200 og samme bestilling; ny nøgle → 409 PAYMENT_PENDING med pendingOrderId', async () => {
    const { auth, user } = await newGuest(t);
    const key = '4b2a3d9e-8f1c-4c6e-9a2b-1d3e5f7a9b0c';
    const first = await postOrder(t, auth, defaultOrder(ctx), key);
    const again = await postOrder(t, auth, defaultOrder(ctx), key);
    expect(again.status).toBe(200);
    expect(again.body.orderId).toBe(first.body.orderId);
    const other = await postOrder(t, auth, defaultOrder(ctx));
    expect(other.status).toBe(409);
    expect(other.body).toMatchObject({
      code: 'PAYMENT_PENDING',
      pendingOrderId: first.body.orderId,
    });
    expect(await payments(user.id)).toBe(1);
  });

  it('en afventende frokostbetaling blokerer ikke takeaway (og omvendt)', async () => {
    const guest = await newGuest(t);
    const { rows } = await t.db.query(
      `SELECT sp.id FROM sales_points sp WHERE sp.pos_name = 'HUB1 Kantinen'`,
    );
    await buyLunch({ t, lunchId: ctx.lunchId, salesPointId: rows[0].id }, guest.auth);
    expect((await postOrder(t, guest.auth, defaultOrder(ctx))).status).toBe(201);
  });

  it.each([
    ['et tidspunkt uden for listen', { pickupAt: pickupAt(MONDAY, '15:10') }],
    ['efter vinduet', { pickupAt: pickupAt(MONDAY, '17:00') }],
    ['en lørdag', { pickupAt: pickupAt('2026-12-12', '15:00') }],
    ['et passeret tidspunkt', { pickupAt: pickupAt('2026-12-04', '15:00') }],
    ['et salgssted uden takeaway', { salesPointId: '00000000-0000-4000-8000-000000000000' }],
  ])('%s → 422 SLOT_UNAVAILABLE og ingen betaling', async (_label, overrides) => {
    const { auth, user } = await newGuest(t);
    const body = defaultOrder(ctx, overrides);
    if (overrides.salesPointId) body.salesPointId = ctx.kayis;
    const res = await postOrder(t, auth, body);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('SLOT_UNAVAILABLE');
    expect(await payments(user.id)).toBe(0);
  });

  it('efter fristen kl. 14.00 kan dagens tidspunkter ikke vælges', async () => {
    const { auth, user } = await newGuest(t);
    t.clock.set(new Date(pickupAt(MONDAY, '14:00')));
    const res = await postOrder(t, auth, defaultOrder(ctx));
    expect(res.status).toBe(422);
    expect(await payments(user.id)).toBe(0);
    t.clock.set(new Date(pickupAt(MONDAY, '10:00')));
  });

  it('en deaktiveret ret eller en ret, salgsstedet ikke udleverer → 422 ITEM_UNAVAILABLE med retten i details', async () => {
    const { auth, user } = await newGuest(t);
    const res = await postOrder(
      t,
      auth,
      defaultOrder(ctx, {
        lines: [
          { productId: ctx.products['Dagens varme ret HUB2'], quantity: 1 },
          { productId: ctx.products.Sprout, quantity: 1 },
        ],
      }),
    );
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('ITEM_UNAVAILABLE');
    expect(res.body.details).toEqual([
      expect.objectContaining({ field: ctx.products['Dagens varme ret HUB2'] }),
    ]);
    expect(res.body.details[0].message).toMatch(/Dagens varme ret HUB2/);

    await t.db.query(`UPDATE products SET active = false WHERE id = $1`, [ctx.products.Sprout]);
    const inactive = await postOrder(
      t,
      auth,
      defaultOrder(ctx, { lines: [{ productId: ctx.products.Sprout, quantity: 1 }] }),
    );
    expect(inactive.status).toBe(422);
    await t.db.query(`UPDATE products SET active = true WHERE id = $1`, [ctx.products.Sprout]);
    expect(await payments(user.id)).toBe(0);
  });

  it('en frokost i kurven → 422 ITEM_UNAVAILABLE', async () => {
    const { auth } = await newGuest(t);
    const res = await postOrder(
      t,
      auth,
      defaultOrder(ctx, { lines: [{ productId: ctx.lunchId, quantity: 1 }] }),
    );
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('ITEM_UNAVAILABLE');
  });

  it.each([
    [
      '21 stk. i alt',
      [
        { productId: 'a', quantity: 20 },
        { productId: 'b', quantity: 1 },
      ],
    ],
    [
      'samme ret to gange',
      [
        { productId: 'a', quantity: 1 },
        { productId: 'a', quantity: 1 },
      ],
    ],
    ['0 stk.', [{ productId: 'a', quantity: 0 }]],
    ['ingen linjer', []],
  ])('%s → 400', async (_label, lines) => {
    const { auth, user } = await newGuest(t);
    const ids = { a: ctx.products.Globetrotter, b: ctx.products.Sprout };
    const res = await postOrder(
      t,
      auth,
      defaultOrder(ctx, { lines: lines.map((l) => ({ ...l, productId: ids[l.productId] })) }),
    );
    expect(res.status).toBe(400);
    expect(await payments(user.id)).toBe(0);
  });

  it('20 stk. i alt er tilladt', async () => {
    const { auth } = await newGuest(t);
    const started = await createOrder(ctx, auth, {
      lines: [
        { productId: ctx.products.Globetrotter, quantity: 19 },
        { productId: ctx.products['Dagens kage'], quantity: 1 },
      ],
    });
    expect(started.amountOre).toBe(80000);
  });

  it('uden Idempotency-Key → 400', async () => {
    const { auth } = await newGuest(t);
    expect((await postOrder(t, auth, defaultOrder(ctx), null)).status).toBe(400);
  });
});
