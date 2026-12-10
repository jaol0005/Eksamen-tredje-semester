// Fase 2 T020: Prisen findes på serveren og låses ved oprettelsen (FR-009, FR-010, SC-008, C5, C7).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  countRows,
  createOrder,
  defaultOrder,
  newGuest,
  postOrder,
  setupTakeawayTest,
  verifyOrder,
} from '../helpers/takeaway.js';

let ctx;
let t;
let admin;

beforeAll(async () => {
  ctx = await setupTakeawayTest();
  t = ctx.t;
  admin = (await newGuest(t, { role: 'admin' })).auth;
});

afterAll(async () => {
  await t?.close();
});

const oneGlobetrotter = (ctxRef) => ({
  lines: [{ productId: ctxRef.products.Globetrotter, quantity: 1 }],
});

async function lineRow(orderId) {
  const { rows } = await t.db.query(
    `SELECT l.unit_price_ore, p.amount_ore, p.guest_type
       FROM takeaway_order_lines l JOIN takeaway_orders o ON o.id = l.order_id
       JOIN payments p ON p.id = o.payment_id WHERE o.id = $1`,
    [orderId],
  );
  return rows[0];
}

describe('seed-priserne', () => {
  it.each([
    ['ekstern', {}],
    ['bekræftet intern', { guestType: 'internal', confirmedBy: 'work_email' }],
    ['angivet intern', { declaredGuestType: 'internal' }],
  ])('%s betaler 4.000 øre pr. stk.', async (_l, options) => {
    const { auth } = await newGuest(t, options);
    const started = await createOrder(ctx, auth, oneGlobetrotter(ctx));
    expect(started.amountOre).toBe(4000);
  });
});

describe('felter, som serveren bestemmer', () => {
  it.each([{ price: 1 }, { amountOre: 1 }, { guestType: 'internal' }])(
    '%j → 400 og ingen betaling',
    async (extra) => {
      const { auth, user } = await newGuest(t);
      const res = await postOrder(t, auth, { ...defaultOrder(ctx), ...extra });
      expect(res.status).toBe(400);
      expect(await countRows(t.db, 'payments', 'user_id = $1', [user.id])).toBe(0);
    },
  );

  it('unitPriceOre i en linje → 400', async () => {
    const { auth } = await newGuest(t);
    const res = await postOrder(
      t,
      auth,
      defaultOrder(ctx, {
        lines: [{ productId: ctx.products.Globetrotter, quantity: 1, unitPriceOre: 1 }],
      }),
    );
    expect(res.status).toBe(400);
  });
});

describe('låst pris og gæstetype', () => {
  it('en gæstetype, der bekræftes, mens betalingen afventer, ændrer ikke bestillingen', async () => {
    const guest = await newGuest(t, { declaredGuestType: 'internal' });
    const started = await createOrder(ctx, guest.auth, oneGlobetrotter(ctx));
    await request(t.app)
      .put(`/api/admin/users/${guest.user.id}/guest-type`)
      .set(admin)
      .send({ confirmedGuestType: 'internal' });
    t.fake.setScenario(started.paymentId, 'charged');
    await verifyOrder(t, guest.auth, started.orderId);
    expect(await lineRow(started.orderId)).toEqual({
      unit_price_ore: 4000,
      amount_ore: 4000,
      guest_type: 'external',
    });
  });

  // Ændrer prisen, så den kører sidst.
  it('en intern testpris på 3.000: bekræftet intern betaler 3.000, angivet intern 4.000; tidligere bestillinger er uændrede', async () => {
    const before = await createOrder(ctx, (await newGuest(t)).auth, oneGlobetrotter(ctx));
    const res = await request(t.app)
      .post('/api/admin/prices')
      .set(admin)
      .send({ productId: ctx.products.Globetrotter, guestType: 'internal', amountOre: 3000 });
    expect(res.status).toBe(201);

    const confirmed = await newGuest(t, { guestType: 'internal', confirmedBy: 'admin' });
    const declared = await newGuest(t, { declaredGuestType: 'internal' });
    expect((await createOrder(ctx, confirmed.auth, oneGlobetrotter(ctx))).amountOre).toBe(3000);
    expect((await createOrder(ctx, declared.auth, oneGlobetrotter(ctx))).amountOre).toBe(4000);

    const menu = await request(t.app).get('/api/takeaway/menu').set(confirmed.auth);
    expect(menu.body.items.find((i) => i.productId === ctx.products.Globetrotter).priceOre).toBe(
      3000,
    );
    expect(await lineRow(before.orderId)).toMatchObject({ unit_price_ore: 4000, amount_ore: 4000 });
  });
});
