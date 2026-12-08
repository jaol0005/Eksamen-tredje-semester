// T029: 401/403 og adgang til andres bestillinger (FR-030, C7).
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { freezeTime, orderBody, placeOrder } from './takeaway-helpers.js';

const ctx = createTestContext();
beforeEach(async () => {
  await ctx.reset();
  freezeTime();
});
afterEach(() => vi.useRealTimers());
afterAll(() => ctx.close());

describe('takeaway-adgang', () => {
  it.each([
    ['get', '/api/takeaway/outlets'],
    ['get', '/api/takeaway/orders/mine'],
    ['post', '/api/takeaway/orders'],
  ])('%s %s uden login → 401', async (method, url) => {
    expect((await ctx.api()[method](url)).status).toBe(401);
  });

  it('personale og admin kan ikke bestille som gæst (403)', async () => {
    expect((await ctx.as(USERS.staff2).post('/api/takeaway/orders').send(orderBody(ctx))).status).toBe(403);
    expect((await ctx.as(USERS.admin).post('/api/takeaway/orders').send(orderBody(ctx))).status).toBe(403);
  });

  it('en anden gæsts bestilling giver 404, både ved læsning og verify', async () => {
    const { order } = await placeOrder(ctx, USERS.external);
    expect((await ctx.as(USERS.internal).get(`/api/takeaway/orders/${order.id}`)).status).toBe(404);
    expect((await ctx.as(USERS.internal).post(`/api/takeaway/orders/${order.id}/verify`)).status).toBe(404);
    expect((await ctx.as(USERS.external).get(`/api/takeaway/orders/${order.id}`)).status).toBe(200);
  });

  it('mine bestillinger viser kun egne, nyeste først', async () => {
    await placeOrder(ctx, USERS.external);
    await placeOrder(ctx, USERS.internal);
    await placeOrder(ctx, USERS.external, { outcome: 'declined' });
    const res = await ctx.as(USERS.external).get('/api/takeaway/orders/mine');
    expect(res.body.map((o) => o.status)).toEqual(['failed', 'paid']);
  });
});
