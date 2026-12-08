// T026: serverberegnet pris (FR-004, FR-008, SC-008, C5, C7).
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { freezeTime, orderBody } from './takeaway-helpers.js';
import { query } from '../../src/db/index.js';

const ctx = createTestContext();
beforeEach(async () => {
  await ctx.reset();
  freezeTime();
});
afterEach(() => vi.useRealTimers());
afterAll(() => ctx.close());

describe('takeaway-pris', () => {
  it('menuen viser seks retter til 40 kr. for salgsstedet', async () => {
    const res = await ctx.as(USERS.external).get(`/api/takeaway/menu?outletId=${ctx.data.outletIds['HUB2/Kantinen']}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(6);
    expect(res.body.every((i) => i.priceOre === 4000)).toBe(true);
  });

  it('ekstern gæst betaler 2 × 40 kr.; pris og gæstetype gemmes på bestillingen', async () => {
    const res = await ctx.as(USERS.external).post('/api/takeaway/orders').send(orderBody(ctx));
    expect(res.status).toBe(201);
    expect(res.body.order).toMatchObject({ status: 'pending_payment', totalOre: 8000, isTest: true });
    expect(res.body.order.lines.map((l) => l.unitPriceOre)).toEqual([4000, 4000]);
    const { rows } = await query(
      `SELECT o.guest_type, p.amount_ore, p.purpose FROM takeaway_orders o JOIN payments p ON p.id = o.payment_id`,
    );
    expect(rows).toEqual([{ guest_type: 'external', amount_ore: 8000, purpose: 'takeaway' }]);
  });

  it('intern pris bruges kun for bekræftede interne gæster', async () => {
    // Admin indfører en intern pris på 30 kr. for Sprout
    const sprout = ctx.data.takeawayProductIds.Sprout;
    const price = await ctx.as(USERS.admin).post('/api/admin/prices').send({ productId: sprout, guestType: 'internal', amountOre: 3000 });
    expect(price.status).toBe(201);
    const body = orderBody(ctx, { lines: [{ productId: sprout, quantity: 2 }] });

    const internal = await ctx.as(USERS.internal).post('/api/takeaway/orders').send(body);
    expect(internal.body.order.totalOre).toBe(6000);
    const declared = await ctx.as(USERS.declared).post('/api/takeaway/orders').send(body);
    expect(declared.body.order.totalOre).toBe(8000);
  });

  it.each([
    ['price', 1],
    ['amount', 1],
    ['guestType', 'internal'],
    ['totalOre', 1],
  ])('%s i body giver 400', async (field, value) => {
    const res = await ctx
      .as(USERS.external)
      .post('/api/takeaway/orders')
      .send({ ...orderBody(ctx), [field]: value });
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe(field);
  });

  it('unitPrice på en linje giver 400', async () => {
    const body = orderBody(ctx);
    body.lines[0].unitPriceOre = 1;
    expect((await ctx.as(USERS.external).post('/api/takeaway/orders').send(body)).status).toBe(400);
  });

  it('mere end 20 stk. i alt giver 400', async () => {
    const ids = ctx.data.takeawayProductIds;
    const body = orderBody(ctx, {
      lines: [
        { productId: ids['Globetrotter'], quantity: 15 },
        { productId: ids['Sprout'], quantity: 6 },
      ],
    });
    const res = await ctx.as(USERS.external).post('/api/takeaway/orders').send(body);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/20/);
  });

  it('samme ret to gange og tom kurv giver 400', async () => {
    const id = ctx.data.takeawayProductIds.Sprout;
    expect(
      (
        await ctx
          .as(USERS.external)
          .post('/api/takeaway/orders')
          .send(
            orderBody(ctx, {
              lines: [
                { productId: id, quantity: 1 },
                { productId: id, quantity: 1 },
              ],
            }),
          )
      ).status,
    ).toBe(400);
    expect(
      (
        await ctx
          .as(USERS.external)
          .post('/api/takeaway/orders')
          .send(orderBody(ctx, { lines: [] }))
      ).status,
    ).toBe(400);
  });

  it('en ret, der ikke udleveres på salgsstedet eller er deaktiveret, giver 409', async () => {
    const sprout = ctx.data.takeawayProductIds.Sprout;
    await query(`DELETE FROM product_outlets WHERE product_id = $1 AND outlet_id = $2`, [sprout, ctx.data.outletIds['HUB2/Kantinen']]);
    const res = await ctx.as(USERS.external).post('/api/takeaway/orders').send(orderBody(ctx));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PRODUCT_UNAVAILABLE');
  });

  it('et salgssted uden takeaway giver 404', async () => {
    const res = await ctx
      .as(USERS.external)
      .post('/api/takeaway/orders')
      .send(orderBody(ctx, { outletId: ctx.data.outletIds['HUB1/Kayīs'] }));
    expect(res.status).toBe(404);
  });
});
