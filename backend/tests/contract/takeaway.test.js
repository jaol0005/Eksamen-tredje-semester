// T025 og T043: takeaway-endpoints svarer som kontrakten (openapi.yaml) beskriver (C8).
import { describe, it, beforeEach, afterEach, afterAll, vi, expect } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { freezeTime, orderBody, placeOrder } from '../integration/takeaway-helpers.js';
import { expectMatchesContract } from './openapi.js';

const ctx = createTestContext();
beforeEach(async () => {
  await ctx.reset();
  freezeTime();
});
afterEach(() => vi.useRealTimers());
afterAll(() => ctx.close());

const outlet = () => ctx.data.outletIds['HUB2/Kantinen'];

describe('kontrakt: takeaway for gæsten', () => {
  it('GET /takeaway/outlets', async () => {
    const res = await ctx.as(USERS.internal).get('/api/takeaway/outlets');
    expectMatchesContract(res, 'get', '/takeaway/outlets');
    expect(res.body[0]).toMatchObject({ hubCode: 'HUB2', isDefaultHub: true });
    expect(res.body).toHaveLength(3);
  });

  it('GET /takeaway/menu', async () => {
    expectMatchesContract(await ctx.as(USERS.external).get(`/api/takeaway/menu?outletId=${outlet()}`), 'get', '/takeaway/menu');
  });

  it('GET /takeaway/slots', async () => {
    expectMatchesContract(
      await ctx.as(USERS.external).get(`/api/takeaway/slots?outletId=${outlet()}&date=2026-12-14`),
      'get',
      '/takeaway/slots',
    );
  });

  it('POST /takeaway/orders (201, 400, 401)', async () => {
    const created = await ctx.as(USERS.external).post('/api/takeaway/orders').send(orderBody(ctx));
    expectMatchesContract(created, 'post', '/takeaway/orders');
    expectMatchesContract(
      await ctx
        .as(USERS.external)
        .post('/api/takeaway/orders')
        .send({ ...orderBody(ctx), price: 1 }),
      'post',
      '/takeaway/orders',
    );
    expectMatchesContract(await ctx.api().post('/api/takeaway/orders').send(orderBody(ctx)), 'post', '/takeaway/orders');
  });

  it('POST /takeaway/orders/{orderId}/verify, GET /takeaway/orders/{orderId} og /mine', async () => {
    const { order, verified } = await placeOrder(ctx, USERS.external);
    expectMatchesContract(verified, 'post', '/takeaway/orders/{orderId}/verify');
    expectMatchesContract(await ctx.as(USERS.external).get(`/api/takeaway/orders/${order.id}`), 'get', '/takeaway/orders/{orderId}');
    expectMatchesContract(await ctx.as(USERS.external).get('/api/takeaway/orders/mine'), 'get', '/takeaway/orders/mine');
    expectMatchesContract(await ctx.as(USERS.internal).get(`/api/takeaway/orders/${order.id}`), 'get', '/takeaway/orders/{orderId}');
  });
});

describe('kontrakt: takeaway for personalet', () => {
  it('GET /staff/takeaway/orders og /production', async () => {
    await placeOrder(ctx, USERS.external);
    const list = await ctx.as(USERS.staff2).get(`/api/staff/takeaway/orders?outletId=${outlet()}&date=2026-12-14`);
    expectMatchesContract(list, 'get', '/staff/takeaway/orders');
    const prod = await ctx.as(USERS.staff2).get(`/api/staff/takeaway/production?outletId=${outlet()}&date=2026-12-14`);
    expectMatchesContract(prod, 'get', '/staff/takeaway/production');
    expectMatchesContract(
      await ctx.as(USERS.external).get(`/api/staff/takeaway/orders?outletId=${outlet()}&date=2026-12-14`),
      'get',
      '/staff/takeaway/orders',
    );
  });
});
