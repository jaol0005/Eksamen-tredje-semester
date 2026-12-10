// T077: Admin vedligeholder stamdata (FR-008, FR-026, US4 scenarie 1, 3 og 4, C11).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contractErrors } from '../helpers/contract.js';
import { buyLunch, newGuest, postPurchase, setupLunchTest } from '../helpers/lunch.js';

let ctx;
let t;
let admin;

beforeAll(async () => {
  ctx = await setupLunchTest();
  t = ctx.t;
  admin = (await newGuest(t, { role: 'admin' })).auth;
});

afterAll(async () => {
  await t?.close();
});

const as = (auth) => ({
  get: (url) => request(t.app).get(`/api${url}`).set(auth),
  post: (url, body) => request(t.app).post(`/api${url}`).set(auth).send(body),
  patch: (url, body) => request(t.app).patch(`/api${url}`).set(auth).send(body),
  put: (url, body) => request(t.app).put(`/api${url}`).set(auth).send(body),
});

const ok = (res, method, path) => expect(contractErrors(res, method, path)).toEqual([]);

describe('HUB’er', () => {
  it('admin kan oprette, ændre og deaktivere en HUB', async () => {
    const created = await as(admin).post('/admin/hubs', { code: 'HUB9', name: 'Testhub' });
    expect(created.status).toBe(201);
    ok(created, 'POST', '/admin/hubs');
    expect(created.body).toMatchObject({ code: 'HUB9', name: 'Testhub', active: true });

    const patched = await as(admin).patch(`/admin/hubs/${created.body.id}`, {
      name: 'Ny testhub',
      active: false,
    });
    expect(patched.status).toBe(200);
    ok(patched, 'PATCH', '/admin/hubs/{hubId}');
    expect(patched.body).toMatchObject({ name: 'Ny testhub', active: false });

    const list = await as(admin).get('/admin/hubs');
    ok(list, 'GET', '/admin/hubs');
    expect(list.body.find((h) => h.code === 'HUB9')).toMatchObject({ active: false });
    // Den deaktiverede HUB vises ikke for gæster.
    const publicHubs = await request(t.app).get('/api/hubs');
    expect(publicHubs.body.map((h) => h.code)).not.toContain('HUB9');
  });

  it('samme kode to gange → 409; ugyldig kode → 400; ukendt id → 404', async () => {
    expect((await as(admin).post('/admin/hubs', { code: 'HUB1', name: 'X' })).status).toBe(409);
    expect((await as(admin).post('/admin/hubs', { code: 'hub-x', name: 'X' })).status).toBe(400);
    expect(
      (await as(admin).patch('/admin/hubs/00000000-0000-4000-8000-000000000000', { name: 'X' }))
        .status,
    ).toBe(404);
  });
});

describe('salgssteder', () => {
  it('admin kan oprette og ændre et salgssted med pos_name', async () => {
    const created = await as(admin).post('/admin/sales-points', {
      hubId: ctx.hubIds.HUB2,
      name: 'Caféen',
      posName: 'HUB2 Cafeen',
    });
    expect(created.status).toBe(201);
    ok(created, 'POST', '/admin/sales-points');
    expect(created.body).toMatchObject({ hubCode: 'HUB2', name: 'Caféen', posName: 'HUB2 Cafeen' });

    const patched = await as(admin).patch(`/admin/sales-points/${created.body.id}`, {
      posName: 'HUB2 Cafe',
    });
    ok(patched, 'PATCH', '/admin/sales-points/{salesPointId}');
    expect(patched.body.posName).toBe('HUB2 Cafe');

    const list = await as(admin).get('/admin/sales-points');
    ok(list, 'GET', '/admin/sales-points');
    expect(list.body.find((sp) => sp.id === created.body.id).posName).toBe('HUB2 Cafe');
  });

  it('samme pos_name to gange → 409', async () => {
    const res = await as(admin).post('/admin/sales-points', {
      hubId: ctx.hubIds.HUB2,
      name: 'Andet navn',
      posName: 'HUB1 Kantinen',
    });
    expect(res.status).toBe(409);
  });

  it('et deaktiveret salgssted vises ikke i menuen og giver 409 INACTIVE ved køb', async () => {
    const madboderne = ctx.hub1SalesPoints.find((sp) => sp.name === 'Madboderne');
    const res = await as(admin).patch(`/admin/sales-points/${madboderne.id}`, { active: false });
    expect(res.body.active).toBe(false);

    const { auth } = await newGuest(t);
    const menu = await request(t.app).get('/api/lunch/menu').set(auth);
    expect(menu.body.salesPoints.map((s) => s.salesPoint.name)).not.toContain('Madboderne');
    const buy = await postPurchase(t, auth, {
      salesPointId: madboderne.id,
      productId: ctx.lunchId,
      method: 'card',
    });
    expect(buy.status).toBe(409);
    expect(buy.body.code).toBe('INACTIVE');

    await as(admin).patch(`/admin/sales-points/${madboderne.id}`, { active: true });
  });
});

describe('produkter og priser', () => {
  it('admin kan oprette, ændre og deaktivere et produkt', async () => {
    const created = await as(admin).post('/admin/products', {
      kind: 'lunch',
      name: 'Frokost (test)',
      description: 'Kun til test',
    });
    expect(created.status).toBe(201);
    ok(created, 'POST', '/admin/products');
    expect(created.body).toMatchObject({ name: 'Frokost (test)', active: true, prices: [] });

    const patched = await as(admin).patch(`/admin/products/${created.body.id}`, { active: false });
    ok(patched, 'PATCH', '/admin/products/{productId}');
    expect(patched.body.active).toBe(false);

    const list = await as(admin).get('/admin/products');
    ok(list, 'GET', '/admin/products');
    const lunch = list.body.find((p) => p.id === ctx.lunchId);
    expect(lunch.prices.map((p) => p.amountOre).sort()).toEqual([3095, 6190]);
  });

  it('POST /admin/prices lukker den gældende pris og bruges fra næste køb; tidligere betalinger er uændrede', async () => {
    const { auth } = await newGuest(t);
    const before = await buyLunch(ctx, auth);
    expect(before.amountOre).toBe(6190);

    const res = await as(admin).post('/admin/prices', {
      productId: ctx.lunchId,
      guestType: 'external',
      amountOre: 6500,
    });
    expect(res.status).toBe(201);
    ok(res, 'POST', '/admin/prices');
    expect(res.body).toMatchObject({ guestType: 'external', amountOre: 6500, validTo: null });

    const prices = await as(admin).get(`/admin/prices?productId=${ctx.lunchId}`);
    ok(prices, 'GET', '/admin/prices');
    const external = prices.body.filter((p) => p.guestType === 'external');
    expect(external).toHaveLength(2);
    const old = external.find((p) => p.amountOre === 6190);
    expect(old.validTo).toBe(res.body.validFrom);

    const other = await newGuest(t);
    expect((await buyLunch(ctx, other.auth)).amountOre).toBe(6500);
    const { rows } = await t.db.query(`SELECT amount_ore FROM payments WHERE id = $1`, [
      before.paymentId,
    ]);
    expect(rows[0].amount_ore).toBe(6190);
  });

  it('en pris, der ville overlappe en planlagt pris, afvises, og intet ændres', async () => {
    // En planlagt intern pris fra i morgen (kun muligt direkte i databasen).
    await t.db.withTransaction(async (tx) => {
      await tx.query(
        `UPDATE prices SET valid_to = now() + interval '1 day'
          WHERE product_id = $1 AND guest_type = 'internal' AND valid_to IS NULL`,
        [ctx.lunchId],
      );
      await tx.query(
        `INSERT INTO prices (product_id, guest_type, amount_ore, valid_from)
         VALUES ($1, 'internal', 3200, now() + interval '1 day')`,
        [ctx.lunchId],
      );
    });
    const countBefore = (await as(admin).get(`/admin/prices?productId=${ctx.lunchId}`)).body.length;
    const res = await as(admin).post('/admin/prices', {
      productId: ctx.lunchId,
      guestType: 'internal',
      amountOre: 3000,
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect((await as(admin).get(`/admin/prices?productId=${ctx.lunchId}`)).body).toHaveLength(
      countBefore,
    );
  });

  it('ugyldige priser → 400; ukendt produkt → 404', async () => {
    for (const body of [
      { productId: ctx.lunchId, guestType: 'external', amountOre: 0 },
      { productId: ctx.lunchId, guestType: 'external', amountOre: 12.5 },
      { productId: ctx.lunchId, guestType: 'vip', amountOre: 100 },
      { productId: ctx.lunchId, guestType: 'external', amountOre: 100, validFrom: '2026-01-01' },
    ]) {
      expect((await as(admin).post('/admin/prices', body)).status).toBe(400);
    }
    const res = await as(admin).post('/admin/prices', {
      productId: '00000000-0000-4000-8000-000000000000',
      guestType: 'external',
      amountOre: 100,
    });
    expect(res.status).toBe(404);
  });
});

describe('lejere', () => {
  it('admin kan oprette en lejer med domæner og erstatte domænerne', async () => {
    const created = await as(admin).post('/admin/tenants', {
      name: 'Solsikke A/S',
      domains: ['solsikke.test', 'sol.test'],
    });
    expect(created.status).toBe(201);
    ok(created, 'POST', '/admin/tenants');
    expect(created.body).toMatchObject({ name: 'Solsikke A/S', active: true });
    expect([...created.body.domains].sort()).toEqual(['sol.test', 'solsikke.test']);

    const patched = await as(admin).patch(`/admin/tenants/${created.body.id}`, {
      domains: ['solsikke.test'],
      active: false,
    });
    expect(patched.status).toBe(200);
    ok(patched, 'PATCH', '/admin/tenants/{tenantId}');
    expect(patched.body).toMatchObject({ active: false, domains: ['solsikke.test'] });

    const list = await as(admin).get('/admin/tenants');
    ok(list, 'GET', '/admin/tenants');
    expect(list.body.map((x) => x.name)).toEqual(
      expect.arrayContaining(['Nordlys A/S', 'Havblik ApS', 'Solsikke A/S']),
    );
  });

  it('et domæne, der allerede bruges → 409; store bogstaver eller @ → 400', async () => {
    const dup = await as(admin).post('/admin/tenants', { name: 'Kopi', domains: ['nordlys.test'] });
    expect(dup.status).toBe(409);
    for (const domain of ['Stor.test', '@at.test', 'ingen-punktum']) {
      const res = await as(admin).post('/admin/tenants', {
        name: `Firma ${domain}`,
        domains: [domain],
      });
      expect(res.status).toBe(400);
    }
  });
});

describe('adgang', () => {
  const endpoints = [
    ['GET', '/admin/hubs'],
    ['POST', '/admin/hubs'],
    ['GET', '/admin/sales-points'],
    ['GET', '/admin/products'],
    ['POST', '/admin/prices'],
    ['GET', '/admin/tenants'],
    ['GET', '/admin/users'],
  ];

  it.each(['guest', 'staff'])('%s → 403 på alle admin-endpoints', async (role) => {
    const { auth } = await newGuest(t, { role });
    for (const [method, url] of endpoints) {
      const res = await request(t.app)[method.toLowerCase()](`/api${url}`).set(auth).send({});
      expect(res.status, `${method} ${url}`).toBe(403);
    }
  });

  it('uden token → 401', async () => {
    for (const [method, url] of endpoints) {
      const res = await request(t.app)[method.toLowerCase()](`/api${url}`).send({});
      expect(res.status, `${method} ${url}`).toBe(401);
    }
  });
});
