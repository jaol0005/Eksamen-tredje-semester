// T044: køkkenets oversigt og produktionsliste (FR-017, FR-018, FR-019, FR-022, SC-004).
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { freezeTime, placeOrder } from './takeaway-helpers.js';

const ctx = createTestContext();
beforeEach(async () => {
  await ctx.reset();
  freezeTime();
});
afterEach(() => vi.useRealTimers());
afterAll(() => ctx.close());

const outlet = () => ctx.data.outletIds['HUB2/Kantinen'];
const list = (email = USERS.staff2, date = '2026-12-14') =>
  ctx.as(email).get(`/api/staff/takeaway/orders?outletId=${outlet()}&date=${date}`);

describe('køkkenets oversigt', () => {
  it('viser kun betalte bestillinger, sorteret efter afhentningstid', async () => {
    const ids = ctx.data.takeawayProductIds;
    await placeOrder(ctx, USERS.external, { body: { pickupAt: '2026-12-14T15:00:00.000Z' } });
    await placeOrder(ctx, USERS.internal, {
      body: { pickupAt: '2026-12-14T14:15:00.000Z', lines: [{ productId: ids['Globetrotter'], quantity: 3 }] },
    });
    await placeOrder(ctx, USERS.external, { outcome: 'declined' });
    await placeOrder(ctx, USERS.external, { outcome: 'pending' });
    const res = await list();
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body.map((o) => o.pickupAt)).toEqual(['2026-12-14T14:15:00.000Z', '2026-12-14T15:00:00.000Z']);
    expect(res.body[0]).toMatchObject({ guestName: 'Ivan Intern', orderNumber: 'T-002', status: 'paid' });
    expect(res.body[0].lines).toEqual([expect.objectContaining({ name: 'Globetrotter', quantity: 3 })]);
  });

  it('produktionslisten summerer betalte bestillinger pr. ret og pr. tidspunkt', async () => {
    const ids = ctx.data.takeawayProductIds;
    await placeOrder(ctx, USERS.external, { body: { lines: [{ productId: ids['Sprout'], quantity: 2 }] } });
    await placeOrder(ctx, USERS.internal, {
      body: {
        lines: [
          { productId: ids['Sprout'], quantity: 1 },
          { productId: ids['Homebound'], quantity: 1 },
        ],
      },
    });
    await placeOrder(ctx, USERS.external, { outcome: 'declined', body: { lines: [{ productId: ids['Sprout'], quantity: 5 }] } });
    const res = await ctx.as(USERS.staff2).get(`/api/staff/takeaway/production?outletId=${outlet()}&date=2026-12-14`);
    expect(res.status).toBe(200);
    expect(res.body.totals).toEqual([
      { productId: ids['Homebound'], name: 'Homebound', quantity: 1 },
      { productId: ids['Sprout'], name: 'Sprout', quantity: 3 },
    ]);
    expect(res.body.bySlot).toHaveLength(1);
    expect(res.body.bySlot[0].pickupAt).toBe('2026-12-14T14:30:00.000Z');
  });

  it('personale for et andet salgssted får 403; gæst får 403; admin har adgang', async () => {
    expect((await list(USERS.staff1)).status).toBe(403);
    expect((await list(USERS.external)).status).toBe(403);
    expect((await list(USERS.admin)).status).toBe(200);
    expect((await ctx.api().get(`/api/staff/takeaway/orders?outletId=${outlet()}&date=2026-12-14`)).status).toBe(401);
  });

  it('ETag: uændret liste giver 304; en ny betalt bestilling giver et nyt svar', async () => {
    await placeOrder(ctx, USERS.external);
    const first = await list();
    expect(first.headers.etag).toBeTruthy();
    const second = await ctx
      .as(USERS.staff2)
      .get(`/api/staff/takeaway/orders?outletId=${outlet()}&date=2026-12-14`)
      .set('If-None-Match', first.headers.etag);
    expect(second.status).toBe(304);
    await placeOrder(ctx, USERS.internal);
    const third = await ctx
      .as(USERS.staff2)
      .get(`/api/staff/takeaway/orders?outletId=${outlet()}&date=2026-12-14`)
      .set('If-None-Match', first.headers.etag);
    expect(third.status).toBe(200);
    expect(third.body).toHaveLength(2);
  });

  it('en anden dag er tom', async () => {
    await placeOrder(ctx, USERS.external);
    expect((await list(USERS.staff2, '2026-12-15')).body).toEqual([]);
  });
});
