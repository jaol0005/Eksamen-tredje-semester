// T056 (fase 2): administration af takeaway – retter, priser og tider (FR-023–FR-025).
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { freezeTime, orderBody, placeOrder } from './takeaway-helpers.js';
import { query } from '../../src/db/index.js';

const ctx = createTestContext();
beforeEach(async () => {
  await ctx.reset();
  freezeTime();
});
afterEach(() => vi.useRealTimers());
afterAll(() => ctx.close());

const admin = () => ctx.as(USERS.admin);
const SETTINGS = {
  weekdays: [1, 2, 3, 4, 5],
  windowStart: '16:00',
  windowEnd: '18:00',
  slotMinutes: 30,
  orderCutoff: '15:00',
  horizonDays: 3,
};

describe('adgang', () => {
  it('gæst og personale får 403 på takeaway-administration', async () => {
    const outletId = ctx.data.outletIds['HUB2/Kantinen'];
    for (const email of [USERS.external, USERS.staff2]) {
      expect((await ctx.as(email).get('/api/admin/takeaway-settings')).status).toBe(403);
      expect((await ctx.as(email).put(`/api/admin/outlets/${outletId}/takeaway-settings`).send(SETTINGS)).status).toBe(403);
      expect((await ctx.as(email).put(`/api/admin/products/${ctx.data.lunchProductId}/outlets`).send({ outletIds: [] })).status).toBe(403);
    }
  });
});

describe('retter og salgssteder', () => {
  it('en ny takeaway-ret med pris kan sættes på et salgssted og vises i menuen', async () => {
    const p = await admin().post('/api/admin/products').send({ kind: 'takeaway', name: 'Suppe' });
    await admin().post('/api/admin/prices').send({ productId: p.body.id, guestType: 'external', amountOre: 3500 });
    await admin().post('/api/admin/prices').send({ productId: p.body.id, guestType: 'internal', amountOre: 3000 });
    const outletId = ctx.data.outletIds['HUB2/Kantinen'];
    const put = await admin()
      .put(`/api/admin/products/${p.body.id}/outlets`)
      .send({ outletIds: [outletId] });
    expect(put.status).toBe(200);
    const menu = await ctx.as(USERS.external).get(`/api/takeaway/menu?outletId=${outletId}`);
    expect(menu.body.find((m) => m.productId === p.body.id)).toMatchObject({ name: 'Suppe', priceOre: 3500 });
  });

  it('en deaktiveret ret i kurven giver 409', async () => {
    const id = ctx.data.takeawayProductIds.Sprout;
    await admin().patch(`/api/admin/products/${id}`).send({ active: false });
    const res = await ctx.as(USERS.external).post('/api/takeaway/orders').send(orderBody(ctx));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PRODUCT_UNAVAILABLE');
  });

  it('en prisændring ændrer ikke betalte bestillingslinjer', async () => {
    const { order } = await placeOrder(ctx, USERS.external);
    const id = ctx.data.takeawayProductIds['Dagens varme ret'];
    await admin().post('/api/admin/prices').send({ productId: id, guestType: 'external', amountOre: 5500 });
    const { rows } = await query(`SELECT unit_price_ore FROM takeaway_order_lines WHERE order_id = $1 AND product_id = $2`, [order.id, id]);
    expect(rows[0].unit_price_ore).toBe(4000);
    const after = await ctx.as(USERS.external).get(`/api/takeaway/orders/${order.id}`);
    expect(after.body.totalOre).toBe(8000);
  });
});

describe('takeaway-tider', () => {
  it('nye tider gemmes og bruges til ledige tidspunkter', async () => {
    const outletId = ctx.data.outletIds['HUB2/Kantinen'];
    const put = await admin().put(`/api/admin/outlets/${outletId}/takeaway-settings`).send(SETTINGS);
    expect(put.status).toBe(200);
    const list = await admin().get('/api/admin/takeaway-settings');
    expect(list.body.find((o) => o.outletId === outletId).settings).toEqual(SETTINGS);
    const slots = await ctx.as(USERS.external).get(`/api/takeaway/slots?outletId=${outletId}&date=2026-12-14`);
    expect(slots.body.slots).toEqual([
      '2026-12-14T15:00:00.000Z',
      '2026-12-14T15:30:00.000Z',
      '2026-12-14T16:00:00.000Z',
      '2026-12-14T16:30:00.000Z',
    ]);
  });

  it.each([
    [{ ...SETTINGS, windowStart: '18:00', windowEnd: '16:00' }],
    [{ ...SETTINGS, slotMinutes: 4 }],
    [{ ...SETTINGS, weekdays: [] }],
    [{ ...SETTINGS, windowStart: '25:00' }],
  ])('ugyldige tider giver 400: %j', async (body) => {
    const res = await admin().put(`/api/admin/outlets/${ctx.data.outletIds['HUB2/Kantinen']}/takeaway-settings`).send(body);
    expect(res.status).toBe(400);
  });
});
