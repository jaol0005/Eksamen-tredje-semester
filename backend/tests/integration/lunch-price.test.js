// T027 og T046 (fase 1): serverberegnet pris og registrering (FR-002–FR-004, FR-024, SC-006, SC-008).
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { buyLunch, lunchBody } from './lunch-helpers.js';
import { query } from '../../src/db/index.js';

const ctx = createTestContext();
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

describe('frokostpris', () => {
  it('ny gæst betaler den eksterne pris 6.190 øre', async () => {
    const reg = await ctx
      .api()
      .post('/api/auth/register')
      .send({ email: 'ny@example.com', password: 'hemmelig123', name: 'Ny', defaultHubId: ctx.data.hubIds.HUB1 });
    const res = await ctx.api().post('/api/lunch/purchases').set('Authorization', `Bearer ${reg.body.token}`).send(lunchBody(ctx));
    expect(res.status).toBe(201);
    expect(res.body.amountOre).toBe(6190);
  });

  it('bekræftet intern betaler 3.095 øre; angivet intern uden bekræftelse betaler 6.190 øre', async () => {
    expect((await buyLunch(ctx, USERS.internal)).started.amountOre).toBe(3095);
    expect((await buyLunch(ctx, USERS.declared)).started.amountOre).toBe(6190);
  });

  it('menuen viser prisen for den bekræftede gæstetype', async () => {
    const outletId = ctx.data.outletIds['HUB2/Kantinen'];
    const ext = await ctx.as(USERS.declared).get(`/api/lunch/menu?outletId=${outletId}`);
    expect(ext.body).toMatchObject({ guestType: 'external', items: [{ name: 'Frokost', priceOre: 6190 }] });
    const int = await ctx.as(USERS.internal).get(`/api/lunch/menu?outletId=${outletId}`);
    expect(int.body.items[0].priceOre).toBe(3095);
  });

  it.each([
    ['price', 1],
    ['amount', 1],
    ['guestType', 'internal'],
    ['amountOre', 1],
  ])('%s i body → 400', async (field, value) => {
    const res = await ctx
      .as(USERS.external)
      .post('/api/lunch/purchases')
      .send({ ...lunchBody(ctx), [field]: value });
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe(field);
  });

  it('betalingen registreres med HUB, salgssted, gæstetype, metode, beløb, source og is_test', async () => {
    await buyLunch(ctx, USERS.internal, { body: { method: 'apple_pay', outletId: ctx.data.outletIds['HUB1/Madboderne'] } });
    const { rows } = await query(
      `SELECT h.code, o.name, p.guest_type, p.method, p.method_simulated, p.amount_ore, p.source, p.is_test, p.status, p.confirmed_at IS NOT NULL AS has_time
       FROM payments p JOIN outlets o ON o.id = p.outlet_id JOIN hubs h ON h.id = o.hub_id`,
    );
    expect(rows).toEqual([
      {
        code: 'HUB1',
        name: 'Madboderne',
        guest_type: 'internal',
        method: 'apple_pay',
        method_simulated: true,
        amount_ore: 3095,
        source: 'app',
        is_test: true,
        status: 'confirmed',
        has_time: true,
      },
    ]);
  });

  it('skift af standard-HUB gemmes på profilen (forvalg i menuen)', async () => {
    const res = await ctx.as(USERS.external).patch('/api/me').send({ defaultHubId: ctx.data.hubIds.HUB3 });
    expect(res.status).toBe(200);
    expect(res.body.defaultHubId).toBe(ctx.data.hubIds.HUB3);
  });
});
