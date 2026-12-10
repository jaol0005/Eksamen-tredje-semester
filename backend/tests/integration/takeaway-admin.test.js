// Fase 2 T052: Admin styrer takeaway pr. salgssted (FR-025, FR-026, US4 scenarie 1–2).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contractErrors } from '../helpers/contract.js';
import {
  MONDAY,
  createPaidOrder,
  defaultOrder,
  newGuest,
  pickupAt,
  postOrder,
  setupTakeawayTest,
} from '../helpers/takeaway.js';

let ctx;
let t;
let admin;
let staff;

beforeAll(async () => {
  ctx = await setupTakeawayTest();
  t = ctx.t;
  admin = (await newGuest(t, { role: 'admin' })).auth;
  staff = (await newGuest(t, { role: 'staff' })).auth;
});

afterAll(async () => {
  await t?.close();
});

const SETTINGS = {
  enabled: true,
  weekdays: [1, 2, 3, 4, 5],
  windowStart: '15:00',
  windowEnd: '17:00',
  slotMinutes: 15,
  orderCutoff: '14:00',
  horizonDays: 5,
};
const base = (spId) => `/api/admin/takeaway/sales-points/${spId}`;
const putSettings = (spId, body) =>
  request(t.app)
    .put(`${base(spId)}/settings`)
    .set(admin)
    .send(body);
const options = async (auth) =>
  (await request(t.app).get('/api/takeaway/pickup-options').set(auth)).body;
const spIdsIn = (opts) => opts.hubs.flatMap((h) => h.salesPoints.map((s) => s.salesPoint.id));

describe('GET /api/admin/takeaway/sales-points', () => {
  it('viser alle salgssteder; Kayīs og Madboderne med enabled = false og settings = null', async () => {
    const res = await request(t.app).get('/api/admin/takeaway/sales-points').set(admin);
    expect(res.status).toBe(200);
    expect(contractErrors(res, 'GET', '/admin/takeaway/sales-points')).toEqual([]);
    expect(res.body).toHaveLength(5);
    const kayis = res.body.find((s) => s.salesPoint.id === ctx.kayis);
    expect(kayis).toMatchObject({
      enabled: false,
      settings: null,
      offeringProductIds: [],
      closedDates: [],
    });
    const hub1 = res.body.find((s) => s.salesPoint.id === ctx.kantine.HUB1);
    expect(hub1).toMatchObject({ enabled: true, settings: SETTINGS });
    expect(hub1.offeringProductIds).toHaveLength(6);
  });
});

describe('PUT …/settings', () => {
  it('enabled = false fjerner salgsstedet fra pickup-options, mens betalte bestillinger står i overview', async () => {
    const guest = await newGuest(t);
    await createPaidOrder(ctx, guest.auth, {
      salesPointId: ctx.kantine.HUB3,
      lines: [{ productId: ctx.products.Sprout, quantity: 1 }],
    });
    const res = await putSettings(ctx.kantine.HUB3, { ...SETTINGS, enabled: false });
    expect(res.status).toBe(200);
    expect(
      contractErrors(res, 'PUT', '/admin/takeaway/sales-points/{salesPointId}/settings'),
    ).toEqual([]);
    expect(res.body.enabled).toBe(false);
    expect(spIdsIn(await options(guest.auth))).not.toContain(ctx.kantine.HUB3);
    const overview = await request(t.app)
      .get(`/api/staff/takeaway/overview?hubId=${ctx.hubIds.HUB3}`)
      .set(staff);
    expect(overview.body.slots.flatMap((s) => s.orders)).toHaveLength(1);
    await putSettings(ctx.kantine.HUB3, SETTINGS);
  });

  it('nye tider gælder nye bestillinger; tidligere bestillinger er uændrede', async () => {
    const guest = await newGuest(t);
    const before = await createPaidOrder(ctx, guest.auth, {
      salesPointId: ctx.kantine.HUB2,
      lines: [{ productId: ctx.products.Sprout, quantity: 1 }],
    });
    await putSettings(ctx.kantine.HUB2, {
      ...SETTINGS,
      windowStart: '16:00',
      windowEnd: '18:00',
      slotMinutes: 30,
    });
    const opts = await options(guest.auth);
    const hub2 = opts.hubs.find((h) => h.hub.code === 'HUB2').salesPoints[0];
    expect(hub2.days[0].slots.map((s) => s.timeLocal)).toEqual([
      '16:00',
      '16:30',
      '17:00',
      '17:30',
    ]);
    const old = await postOrder(
      t,
      (await newGuest(t)).auth,
      defaultOrder(ctx, {
        salesPointId: ctx.kantine.HUB2,
        lines: [{ productId: ctx.products.Sprout, quantity: 1 }],
      }),
    );
    expect(old.status).toBe(422);
    const order = await request(t.app)
      .get(`/api/takeaway/orders/${before.started.orderId}`)
      .set(guest.auth);
    expect(order.body).toMatchObject({ pickupTimeLocal: '15:00', status: 'paid' });
    await putSettings(ctx.kantine.HUB2, SETTINGS);
  });

  it.each([
    ['windowEnd før windowStart', { windowEnd: '14:00' }],
    ['orderCutoff efter windowStart', { orderCutoff: '15:30' }],
    ['slotMinutes = 7', { slotMinutes: 7 }],
    ['ukendt felt', { color: 'rød' }],
    ['en ugedag to gange', { weekdays: [1, 1] }],
  ])('%s → 400', async (_l, change) => {
    expect((await putSettings(ctx.kantine.HUB1, { ...SETTINGS, ...change })).status).toBe(400);
  });

  it('Kayīs kan få takeaway slået til', async () => {
    const res = await putSettings(ctx.kayis, SETTINGS);
    expect(res.body).toMatchObject({ enabled: true, settings: SETTINGS });
    const { auth } = await newGuest(t);
    expect(spIdsIn(await options(auth))).toContain(ctx.kayis);
    await putSettings(ctx.kayis, { ...SETTINGS, enabled: false });
  });

  it('et ukendt salgssted → 404', async () => {
    expect((await putSettings('00000000-0000-4000-8000-000000000000', SETTINGS)).status).toBe(404);
  });
});

describe('PUT …/offerings', () => {
  it('erstatter listen; et produkt med kind = lunch → 400', async () => {
    const res = await request(t.app)
      .put(`${base(ctx.kantine.HUB1)}/offerings`)
      .set(admin)
      .send({ productIds: [ctx.products.Sprout, ctx.products['Dagens kage']] });
    expect(res.status).toBe(200);
    expect(res.body.offeringProductIds.sort()).toEqual(
      [ctx.products.Sprout, ctx.products['Dagens kage']].sort(),
    );
    const { auth } = await newGuest(t);
    const menu = await request(t.app)
      .get(`/api/takeaway/menu?salesPointId=${ctx.kantine.HUB1}`)
      .set(auth);
    expect(menu.body.items.map((i) => i.name).sort()).toEqual(['Dagens kage', 'Sprout']);

    const lunch = await request(t.app)
      .put(`${base(ctx.kantine.HUB1)}/offerings`)
      .set(admin)
      .send({ productIds: [ctx.lunchId] });
    expect(lunch.status).toBe(400);

    await request(t.app)
      .put(`${base(ctx.kantine.HUB1)}/offerings`)
      .set(admin)
      .send({
        productIds: [
          'Dagens varme ret HUB1',
          'Dagens vegetarret HUB1',
          'Globetrotter',
          'Sprout',
          'Homebound',
          'Dagens kage',
        ].map((n) => ctx.products[n]),
      });
  });
});

describe('lukkedage', () => {
  it('POST fjerner dagen fra pickup-options, og DELETE genåbner den', async () => {
    const { auth } = await newGuest(t);
    const add = await request(t.app)
      .post(`${base(ctx.kantine.HUB1)}/closed-dates`)
      .set(admin)
      .send({ date: MONDAY, note: 'Personaledag' });
    expect(add.status).toBe(200);
    expect(add.body.closedDates).toEqual([{ date: MONDAY, note: 'Personaledag' }]);
    expect(
      (
        await request(t.app)
          .post(`${base(ctx.kantine.HUB1)}/closed-dates`)
          .set(admin)
          .send({ date: MONDAY })
      ).status,
    ).toBe(200);
    const hub1 = (await options(auth)).hubs.find((h) => h.hub.code === 'HUB1').salesPoints[0];
    expect(hub1.days.map((d) => d.date)).not.toContain(MONDAY);

    const del = await request(t.app)
      .delete(`${base(ctx.kantine.HUB1)}/closed-dates/${MONDAY}`)
      .set(admin);
    expect(del.status).toBe(200);
    expect(del.body.closedDates).toEqual([]);
    const again = (await options(auth)).hubs.find((h) => h.hub.code === 'HUB1').salesPoints[0];
    expect(again.days[0].date).toBe(MONDAY);
  });
});

describe('retter og priser via fase 1’s admin', () => {
  it('en deaktiveret ret forsvinder fra menuen; en ny pris bruges ved næste bestilling; tidligere bestillinger er uændrede', async () => {
    const guest = await newGuest(t);
    const before = await createPaidOrder(ctx, guest.auth, {
      lines: [{ productId: ctx.products.Homebound, quantity: 1 }],
    });
    await request(t.app)
      .patch(`/api/admin/products/${ctx.products.Homebound}`)
      .set(admin)
      .send({ active: false });
    const menu = await request(t.app)
      .get(`/api/takeaway/menu?salesPointId=${ctx.kantine.HUB1}`)
      .set(guest.auth);
    expect(menu.body.items.map((i) => i.name)).not.toContain('Homebound');

    await request(t.app)
      .post('/api/admin/prices')
      .set(admin)
      .send({ productId: ctx.products['Dagens kage'], guestType: 'external', amountOre: 2500 });
    const next = await postOrder(
      t,
      (await newGuest(t)).auth,
      defaultOrder(ctx, {
        lines: [{ productId: ctx.products['Dagens kage'], quantity: 2 }],
      }),
    );
    expect(next.body.amountOre).toBe(5000);
    const old = await request(t.app)
      .get(`/api/takeaway/orders/${before.started.orderId}`)
      .set(guest.auth);
    expect(old.body).toMatchObject({
      amountOre: 4000,
      salesPoint: 'Kantinen',
      pickupTimeLocal: '15:00',
    });
    expect(old.body.lines[0]).toMatchObject({ productName: 'Homebound', unitPriceOre: 4000 });
  });

  it('admin opretter en takeaway-ret med pris, vælger den i offerings, og den kan bestilles', async () => {
    const product = await request(t.app)
      .post('/api/admin/products')
      .set(admin)
      .send({ kind: 'takeaway', name: 'Fredagspizza', description: 'Kun om fredagen' });
    expect(product.status).toBe(201);
    for (const guestType of ['internal', 'external']) {
      await request(t.app)
        .post('/api/admin/prices')
        .set(admin)
        .send({ productId: product.body.id, guestType, amountOre: 5500 });
    }
    const current = await request(t.app).get('/api/admin/takeaway/sales-points').set(admin);
    const hub3 = current.body.find((s) => s.salesPoint.id === ctx.kantine.HUB3);
    await request(t.app)
      .put(`${base(ctx.kantine.HUB3)}/offerings`)
      .set(admin)
      .send({ productIds: [...hub3.offeringProductIds, product.body.id] });
    const res = await postOrder(
      t,
      (await newGuest(t)).auth,
      defaultOrder(ctx, {
        salesPointId: ctx.kantine.HUB3,
        pickupAt: pickupAt(MONDAY, '16:00'),
        lines: [{ productId: product.body.id, quantity: 1 }],
      }),
    );
    expect(res.status).toBe(201);
    expect(res.body.amountOre).toBe(5500);
  });
});
