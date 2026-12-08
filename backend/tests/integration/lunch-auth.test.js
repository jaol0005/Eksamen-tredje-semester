// T028 (fase 1): 401/403/404 for frokost (FR-030).
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { buyLunch, lunchBody } from './lunch-helpers.js';

const ctx = createTestContext();
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

describe('frokost-adgang', () => {
  it('uden token → 401', async () => {
    expect((await ctx.api().post('/api/lunch/purchases').send(lunchBody(ctx))).status).toBe(401);
    expect((await ctx.api().get('/api/lunch/purchases/mine')).status).toBe(401);
    expect((await ctx.api().get(`/api/lunch/menu?outletId=${ctx.data.outletIds['HUB1/Kantinen']}`)).status).toBe(401);
  });

  it('personale og admin på gæsteendpoints → 403', async () => {
    for (const email of [USERS.staff1, USERS.admin]) {
      expect((await ctx.as(email).post('/api/lunch/purchases').send(lunchBody(ctx))).status).toBe(403);
      expect((await ctx.as(email).get('/api/lunch/purchases/mine')).status).toBe(403);
    }
  });

  it('en anden gæsts køb → 404', async () => {
    const { started } = await buyLunch(ctx, USERS.external);
    for (const path of ['', '/receipt']) {
      expect((await ctx.as(USERS.internal).get(`/api/lunch/purchases/${started.purchaseId}${path}`)).status).toBe(404);
    }
    expect((await ctx.as(USERS.internal).post(`/api/lunch/purchases/${started.purchaseId}/verify`)).status).toBe(404);
  });
});
