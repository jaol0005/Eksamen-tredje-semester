// T050 (fase 1): administration af stamdata (FR-021, FR-022, FR-030).
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { buyLunch } from './lunch-helpers.js';
import { query } from '../../src/db/index.js';

const ctx = createTestContext();
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

const admin = () => ctx.as(USERS.admin);

describe('adgang', () => {
  it.each([
    ['get', '/api/admin/hubs'],
    ['post', '/api/admin/outlets'],
    ['get', '/api/admin/products'],
    ['post', '/api/admin/prices'],
    ['get', '/api/admin/lessees'],
    ['get', '/api/admin/users'],
  ])('%s %s: 401 uden token, 403 for gæst og personale', async (method, url) => {
    expect((await ctx.api()[method](url)).status).toBe(401);
    expect((await ctx.as(USERS.external)[method](url)).status).toBe(403);
    expect((await ctx.as(USERS.staff1)[method](url)).status).toBe(403);
  });
});

describe("HUB'er og salgssteder", () => {
  it('opret, omdøb og deaktivér HUB og salgssted', async () => {
    const hub = await admin().post('/api/admin/hubs').send({ code: 'HUB4', name: 'Nyt hus' });
    expect(hub.status).toBe(201);
    const outlet = await admin().post('/api/admin/outlets').send({ hubId: hub.body.id, name: 'Caféen' });
    expect(outlet.status).toBe(201);
    const renamed = await admin().patch(`/api/admin/outlets/${outlet.body.id}`).send({ name: 'Café 4' });
    expect(renamed.body.name).toBe('Café 4');
    const off = await admin().patch(`/api/admin/hubs/${hub.body.id}`).send({ active: false });
    expect(off.body.active).toBe(false);
    const list = await admin().get('/api/admin/hubs');
    expect(list.body.find((h) => h.code === 'HUB4')).toMatchObject({ active: false });
  });

  it('dobbelt HUB-kode giver 409', async () => {
    const res = await admin().post('/api/admin/hubs').send({ code: 'HUB1', name: 'Igen' });
    expect(res.status).toBe(409);
  });

  it('et deaktiveret salgssted kan ikke vælges ved køb (409)', async () => {
    const outletId = ctx.data.outletIds['HUB1/Kayīs'];
    await admin().patch(`/api/admin/outlets/${outletId}`).send({ active: false });
    const res = await ctx
      .as(USERS.external)
      .post('/api/lunch/purchases')
      .send({ outletId, productId: ctx.data.lunchProductId, method: 'card' });
    expect(res.status).toBe(409);
  });
});

describe('produkter og priser', () => {
  it('opret produkt og pris; produktet vises med gældende pris', async () => {
    const p = await admin().post('/api/admin/products').send({ kind: 'takeaway', name: 'Suppe' });
    expect(p.status).toBe(201);
    const price = await admin().post('/api/admin/prices').send({ productId: p.body.id, guestType: 'external', amountOre: 3500 });
    expect(price.status).toBe(201);
    const list = await admin().get('/api/admin/products');
    const suppe = list.body.find((x) => x.id === p.body.id);
    expect(suppe.prices).toEqual([expect.objectContaining({ guestType: 'external', amountOre: 3500, validTo: null })]);
  });

  it('ny pris afslutter den gamle og ændrer ikke betalte køb', async () => {
    const { started } = await buyLunch(ctx, USERS.external);
    const res = await admin()
      .post('/api/admin/prices')
      .send({ productId: ctx.data.lunchProductId, guestType: 'external', amountOre: 6500 });
    expect(res.status).toBe(201);
    const prices = await query(
      `SELECT amount_ore, valid_to FROM prices WHERE product_id = $1 AND guest_type = 'external' ORDER BY valid_from`,
      [ctx.data.lunchProductId],
    );
    expect(prices.rows).toHaveLength(2);
    expect(prices.rows[0].valid_to).not.toBeNull();
    expect(prices.rows[1]).toMatchObject({ amount_ore: 6500, valid_to: null });
    const paid = await query(`SELECT p.amount_ore FROM lunch_purchases l JOIN payments p ON p.id = l.payment_id WHERE l.id = $1`, [
      started.purchaseId,
    ]);
    expect(paid.rows[0].amount_ore).toBe(6190);
  });

  it('beløb skal være et helt antal øre over 0 (400)', async () => {
    const res = await admin()
      .post('/api/admin/prices')
      .send({ productId: ctx.data.lunchProductId, guestType: 'external', amountOre: 61.9 });
    expect(res.status).toBe(400);
  });
});

describe('lejere og gæstetyper', () => {
  it('opret lejer med domæner og ret domænerne', async () => {
    const l = await admin()
      .post('/api/admin/lessees')
      .send({ name: 'Nyt Firma', domains: ['nytfirma.dk'] });
    expect(l.status).toBe(201);
    const upd = await admin()
      .patch(`/api/admin/lessees/${l.body.id}`)
      .send({ domains: ['nytfirma.dk', 'nytfirma.com'] });
    expect(upd.body.domains.sort()).toEqual(['nytfirma.com', 'nytfirma.dk']);
  });

  it('listen over gæster, der har angivet intern, og admin bekræfter og fjerner intern', async () => {
    const pending = await admin().get('/api/admin/users?pendingGuestType=true');
    expect(pending.body.map((u) => u.email)).toEqual([USERS.declared]);
    const id = ctx.data.userIds[USERS.declared];
    const ok = await admin().post(`/api/admin/users/${id}/guest-type`).send({ confirmedGuestType: 'internal' });
    expect(ok.body).toMatchObject({ confirmedGuestType: 'internal', guestTypeConfirmedBy: 'admin' });
    const back = await admin().post(`/api/admin/users/${id}/guest-type`).send({ confirmedGuestType: 'external' });
    expect(back.body.confirmedGuestType).toBe('external');
  });
});
