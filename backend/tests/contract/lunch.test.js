// T025 (fase 1): frokost-endpoints svarer som kontrakten (C8).
import { describe, it, beforeEach, afterAll } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { buyLunch, lunchBody } from '../integration/lunch-helpers.js';
import { expectMatchesContract } from './openapi.js';

const ctx = createTestContext();
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

describe('kontrakt: frokost', () => {
  it('menu, køb, status, verify, mine og kvittering', async () => {
    expectMatchesContract(
      await ctx.as(USERS.external).get(`/api/lunch/menu?outletId=${ctx.data.outletIds['HUB1/Kantinen']}`),
      'get',
      '/lunch/menu',
    );
    expectMatchesContract(
      await ctx
        .as(USERS.external)
        .post('/api/lunch/purchases')
        .send({ ...lunchBody(ctx), price: 1 }),
      'post',
      '/lunch/purchases',
    );
    const created = await ctx.as(USERS.internal).post('/api/lunch/purchases').send(lunchBody(ctx));
    expectMatchesContract(created, 'post', '/lunch/purchases');
    const { started, verified } = await buyLunch(ctx, USERS.external);
    expectMatchesContract(verified, 'post', '/lunch/purchases/{purchaseId}/verify');
    expectMatchesContract(
      await ctx.as(USERS.external).get(`/api/lunch/purchases/${started.purchaseId}`),
      'get',
      '/lunch/purchases/{purchaseId}',
    );
    expectMatchesContract(await ctx.as(USERS.external).get('/api/lunch/purchases/mine'), 'get', '/lunch/purchases/mine');
    expectMatchesContract(
      await ctx.as(USERS.external).get(`/api/lunch/purchases/${started.purchaseId}/receipt`),
      'get',
      '/lunch/purchases/{purchaseId}/receipt',
    );
    expectMatchesContract(
      await ctx.as(USERS.internal).get(`/api/lunch/purchases/${started.purchaseId}/receipt`),
      'get',
      '/lunch/purchases/{purchaseId}/receipt',
    );
  });

  it('kerne: hubs, me, products, auth', async () => {
    expectMatchesContract(await ctx.api().get('/api/hubs'), 'get', '/hubs');
    expectMatchesContract(await ctx.as(USERS.external).get('/api/me'), 'get', '/me');
    expectMatchesContract(await ctx.as(USERS.external).get('/api/products?kind=lunch'), 'get', '/products');
    expectMatchesContract(await ctx.api().post('/api/auth/login').send({ email: USERS.admin, password: 'forkert' }), 'post', '/auth/login');
    expectMatchesContract(await ctx.api().get('/api/health'), 'get', '/health');
  });
});
