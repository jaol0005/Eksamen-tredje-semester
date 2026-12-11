// T027 og T046 (fase 1) efter feedback 11/12: alle med login er medarbejdere og betaler medarbejderprisen.
// Eksterne gæster tilføjes som tilkøb til gæsteprisen 60,95 kr. Prisen beregnes altid på serveren.
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { buyLunch, lunchBody } from './lunch-helpers.js';
import { query } from '../../src/db/index.js';

const ctx = createTestContext();
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

describe('frokostpris', () => {
  it('ny medarbejder med lejermail betaler medarbejderprisen 3.095 øre', async () => {
    const reg = await ctx
      .api()
      .post('/api/auth/register')
      .send({ email: 'ny@klp.test', password: 'hemmelig123', name: 'Ny', defaultHubId: ctx.data.hubIds.HUB1 });
    expect(reg.status).toBe(201);
    const res = await ctx.api().post('/api/lunch/purchases').set('Authorization', `Bearer ${reg.body.token}`).send(lunchBody(ctx));
    expect(res.status).toBe(201);
    expect(res.body.amountOre).toBe(3095);
  });

  it('mail uden for lejernes domæner kan ikke oprette en profil', async () => {
    const res = await ctx
      .api()
      .post('/api/auth/register')
      .send({ email: 'gaest@example.com', password: 'hemmelig123', name: 'Gæst', defaultHubId: ctx.data.hubIds.HUB1 });
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe('email');
  });

  it('alle medarbejdere betaler det samme', async () => {
    expect((await buyLunch(ctx, USERS.ivan)).started.amountOre).toBe(3095);
    expect((await buyLunch(ctx, USERS.anna)).started.amountOre).toBe(3095);
  });

  it('to gæster koster 3.095 + 2 × 6.095 øre, og antallet gemmes på købet', async () => {
    const { started, verified } = await buyLunch(ctx, USERS.mette, { body: { guestCount: 2 } });
    expect(started.amountOre).toBe(3095 + 2 * 6095);
    expect(verified.body).toMatchObject({ status: 'confirmed', guestCount: 2, guestUnitPriceOre: 6095 });
    const receipt = await ctx.as(USERS.mette).get(`/api/lunch/purchases/${started.purchaseId}/receipt`);
    expect(receipt.body).toMatchObject({ guestCount: 2, validAllDay: true });
  });

  it('højst 5 gæster pr. køb', async () => {
    const res = await ctx
      .as(USERS.mette)
      .post('/api/lunch/purchases')
      .send(lunchBody(ctx, { guestCount: 6 }));
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe('guestCount');
  });

  it('et nyt forsøg med et andet antal gæster genbruger ikke den afventende betaling', async () => {
    const first = await buyLunch(ctx, USERS.mette, { outcome: 'pending', verify: false });
    const again = await buyLunch(ctx, USERS.mette, { outcome: 'pending', verify: false });
    expect(again.status).toBe(200);
    expect(again.started.purchaseId).toBe(first.started.purchaseId);
    const withGuest = await buyLunch(ctx, USERS.mette, { outcome: 'pending', verify: false, body: { guestCount: 1 } });
    expect(withGuest.status).toBe(201);
    expect(withGuest.started.amountOre).toBe(3095 + 6095);
  });

  it('menuen viser medarbejderpris, gæstepris og dagens ret', async () => {
    const outletId = ctx.data.outletIds['HUB2/Kantinen'];
    const res = await ctx.as(USERS.anna).get(`/api/lunch/menu?outletId=${outletId}`);
    expect(res.body).toMatchObject({ maxGuests: 5, items: [{ name: 'Frokost', priceOre: 3095, guestPriceOre: 6095 }] });
    expect(res.body).toHaveProperty('todaysMenu');
  });

  it.each([
    ['price', 1],
    ['amount', 1],
    ['guestType', 'internal'],
    ['amountOre', 1],
  ])('%s i body → 400', async (field, value) => {
    const res = await ctx
      .as(USERS.mette)
      .post('/api/lunch/purchases')
      .send({ ...lunchBody(ctx), [field]: value });
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe(field);
  });

  it('betalingen registreres med HUB, salgssted, pristype, metode, beløb, source og is_test', async () => {
    await buyLunch(ctx, USERS.ivan, { body: { method: 'apple_pay', outletId: ctx.data.outletIds['HUB1/Madboderne'] } });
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
    const res = await ctx.as(USERS.mette).patch('/api/me').send({ defaultHubId: ctx.data.hubIds.HUB3 });
    expect(res.status).toBe(200);
    expect(res.body.defaultHubId).toBe(ctx.data.hubIds.HUB3);
  });

  it('gæstetypen kan ikke længere angives på profilen', async () => {
    const res = await ctx.as(USERS.mette).patch('/api/me').send({ declaredGuestType: 'internal' });
    expect(res.status).toBe(400);
  });
});
