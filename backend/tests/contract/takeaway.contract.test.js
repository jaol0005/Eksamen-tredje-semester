// Fase 2 T014, T035, T046 og T053: takeaways svar valideres mod backend/openapi.yaml (FR-034, C8, C11).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contractErrors } from '../helpers/contract.js';
import {
  MONDAY,
  createOrder,
  createPaidOrder,
  defaultOrder,
  newGuest,
  pickupAt,
  postOrder,
  setupTakeawayTest,
} from '../helpers/takeaway.js';

let ctx;
let t;
let guest;

beforeAll(async () => {
  ctx = await setupTakeawayTest({ config: { NETS_TIMEOUT_MS: '300' } });
  t = ctx.t;
  guest = await newGuest(t);
});

afterAll(async () => {
  await t?.close();
});

const valid = (res, method, path) => {
  expect(contractErrors(res, method, path), `${method} ${path} ${res.status}`).toEqual([]);
};

describe('gæstens operationer', () => {
  it('GET /takeaway/pickup-options og /takeaway/menu (200, 400, 401, 404)', async () => {
    valid(
      await request(t.app).get('/api/takeaway/pickup-options').set(guest.auth),
      'GET',
      '/takeaway/pickup-options',
    );
    valid(
      await request(t.app).get('/api/takeaway/pickup-options?hubId=x').set(guest.auth),
      'GET',
      '/takeaway/pickup-options',
    );
    valid(
      await request(t.app).get('/api/takeaway/pickup-options'),
      'GET',
      '/takeaway/pickup-options',
    );
    valid(await request(t.app).get('/api/takeaway/menu').set(guest.auth), 'GET', '/takeaway/menu');
    const missing = await request(t.app)
      .get(`/api/takeaway/menu?salesPointId=${ctx.kayis}`)
      .set(guest.auth);
    expect(missing.status).toBe(404);
    valid(missing, 'GET', '/takeaway/menu');
  });

  it('POST /takeaway/orders (201, 200, 400, 401, 403, 409, 422, 504)', async () => {
    const g = await newGuest(t);
    const key = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
    const created = await postOrder(t, g.auth, defaultOrder(ctx), key);
    expect(created.status).toBe(201);
    valid(created, 'POST', '/takeaway/orders');
    const same = await postOrder(t, g.auth, defaultOrder(ctx), key);
    expect(same.status).toBe(200);
    valid(same, 'POST', '/takeaway/orders');
    const pending = await postOrder(t, g.auth, defaultOrder(ctx));
    expect(pending.status).toBe(409);
    valid(pending, 'POST', '/takeaway/orders');

    const h = await newGuest(t);
    valid(
      await postOrder(t, h.auth, { ...defaultOrder(ctx), price: 1 }),
      'POST',
      '/takeaway/orders',
    );
    const slot = await postOrder(
      t,
      h.auth,
      defaultOrder(ctx, { pickupAt: pickupAt(MONDAY, '15:05') }),
    );
    expect(slot.status).toBe(422);
    valid(slot, 'POST', '/takeaway/orders');
    valid(await postOrder(t, {}, defaultOrder(ctx)), 'POST', '/takeaway/orders');
    const staff = await newGuest(t, { role: 'staff' });
    valid(await postOrder(t, staff.auth, defaultOrder(ctx)), 'POST', '/takeaway/orders');

    t.fake.nextBehaviour = { createDelayMs: 1000 };
    const timeout = await postOrder(t, h.auth, defaultOrder(ctx));
    expect(timeout.status).toBe(504);
    valid(timeout, 'POST', '/takeaway/orders');
  });

  it('mine, {id}, verify, checkout og cancel', async () => {
    const g = await newGuest(t);
    const started = await createOrder(ctx, g.auth);
    const id = started.orderId;
    valid(
      await request(t.app).get(`/api/takeaway/orders/${id}/checkout`).set(g.auth),
      'GET',
      '/takeaway/orders/{orderId}/checkout',
    );
    valid(
      await request(t.app).get(`/api/takeaway/orders/${id}`).set(g.auth),
      'GET',
      '/takeaway/orders/{orderId}',
    );
    valid(
      await request(t.app).post(`/api/takeaway/orders/${id}/cancel`).set(g.auth),
      'POST',
      '/takeaway/orders/{orderId}/cancel',
    );

    const paid = await createPaidOrder(ctx, g.auth);
    const pid = paid.started.orderId;
    valid(
      await request(t.app).post(`/api/takeaway/orders/${pid}/verify`).set(g.auth),
      'POST',
      '/takeaway/orders/{orderId}/verify',
    );
    valid(
      await request(t.app).get(`/api/takeaway/orders/${pid}`).set(g.auth),
      'GET',
      '/takeaway/orders/{orderId}',
    );
    const settled = await request(t.app).post(`/api/takeaway/orders/${pid}/cancel`).set(g.auth);
    expect(settled.status).toBe(409);
    valid(settled, 'POST', '/takeaway/orders/{orderId}/cancel');
    valid(
      await request(t.app).get(`/api/takeaway/orders/${pid}/checkout`).set(g.auth),
      'GET',
      '/takeaway/orders/{orderId}/checkout',
    );
    const mine = await request(t.app).get('/api/takeaway/orders/mine').set(g.auth);
    expect(mine.body).toHaveLength(2);
    valid(mine, 'GET', '/takeaway/orders/mine');
    const other = await newGuest(t);
    valid(
      await request(t.app).get(`/api/takeaway/orders/${pid}`).set(other.auth),
      'GET',
      '/takeaway/orders/{orderId}',
    );
  });
});

describe('personalets operationer (T035, T046)', () => {
  it('overview (200, 400, 401, 403, 404), ready, collect, undo og sold-out', async () => {
    const staff = (await newGuest(t, { role: 'staff' })).auth;
    const g = await newGuest(t);
    const paid = await createPaidOrder(ctx, g.auth, {
      salesPointId: ctx.kantine.HUB2,
      lines: [{ productId: ctx.products.Sprout, quantity: 1 }],
    });
    const id = paid.started.orderId;
    const ov = (q, auth = staff) =>
      request(t.app).get(`/api/staff/takeaway/overview?${q}`).set(auth);
    const path = '/staff/takeaway/overview';
    const ok = await ov(`hubId=${ctx.hubIds.HUB2}`);
    expect(ok.status).toBe(200);
    valid(ok, 'GET', path);
    valid(await ov(`hubId=${ctx.hubIds.HUB2}&date=x`), 'GET', path);
    valid(await ov('hubId=00000000-0000-4000-8000-000000000000'), 'GET', path);
    valid(await ov(`hubId=${ctx.hubIds.HUB2}`, {}), 'GET', path);
    valid(await ov(`hubId=${ctx.hubIds.HUB2}`, g.auth), 'GET', path);

    const act = (a) => request(t.app).post(`/api/staff/takeaway/orders/${id}/${a}`).set(staff);
    valid(await act('ready'), 'POST', '/staff/takeaway/orders/{orderId}/ready');
    valid(await act('collect'), 'POST', '/staff/takeaway/orders/{orderId}/collect');
    valid(await act('collect'), 'POST', '/staff/takeaway/orders/{orderId}/collect');
    valid(await act('ready'), 'POST', '/staff/takeaway/orders/{orderId}/ready');
    valid(await act('undo'), 'POST', '/staff/takeaway/orders/{orderId}/undo');
    valid(await act('undo'), 'POST', '/staff/takeaway/orders/{orderId}/undo');
    valid(await act('undo'), 'POST', '/staff/takeaway/orders/{orderId}/undo');
    valid(
      await request(t.app)
        .post('/api/staff/takeaway/orders/00000000-0000-4000-8000-000000000000/ready')
        .set(staff),
      'POST',
      '/staff/takeaway/orders/{orderId}/ready',
    );

    const so = (method, productId) => {
      const url = `/api/staff/takeaway/sales-points/${ctx.kantine.HUB2}/sold-out/${productId}`;
      return request(t.app)[method](url).set(staff);
    };
    const soPath = '/staff/takeaway/sales-points/{salesPointId}/sold-out/{productId}';
    const put = await so('put', ctx.products.Sprout);
    expect(put.status).toBe(204);
    const missing = await so('put', ctx.products['Dagens varme ret HUB1']);
    expect(missing.status).toBe(404);
    valid(missing, 'PUT', soPath);
    expect((await so('delete', ctx.products.Sprout)).status).toBe(204);
  });
});

describe('admins operationer (T053)', () => {
  it('sales-points, settings, offerings og closed-dates', async () => {
    const admin = (await newGuest(t, { role: 'admin' })).auth;
    const base = `/api/admin/takeaway/sales-points/${ctx.kantine.HUB1}`;
    valid(
      await request(t.app).get('/api/admin/takeaway/sales-points').set(admin),
      'GET',
      '/admin/takeaway/sales-points',
    );
    const current = (
      await request(t.app).get('/api/admin/takeaway/sales-points').set(admin)
    ).body.find((s) => s.salesPoint.id === ctx.kantine.HUB1);
    const settings = await request(t.app).put(`${base}/settings`).set(admin).send(current.settings);
    expect(settings.status).toBe(200);
    valid(settings, 'PUT', '/admin/takeaway/sales-points/{salesPointId}/settings');
    valid(
      await request(t.app)
        .put(`${base}/settings`)
        .set(admin)
        .send({ ...current.settings, slotMinutes: 7 }),
      'PUT',
      '/admin/takeaway/sales-points/{salesPointId}/settings',
    );
    valid(
      await request(t.app)
        .put(`${base}/offerings`)
        .set(admin)
        .send({ productIds: current.offeringProductIds }),
      'PUT',
      '/admin/takeaway/sales-points/{salesPointId}/offerings',
    );
    valid(
      await request(t.app)
        .post(`${base}/closed-dates`)
        .set(admin)
        .send({ date: '2026-12-24', note: 'Juleaften' }),
      'POST',
      '/admin/takeaway/sales-points/{salesPointId}/closed-dates',
    );
    valid(
      await request(t.app).delete(`${base}/closed-dates/2026-12-24`).set(admin),
      'DELETE',
      '/admin/takeaway/sales-points/{salesPointId}/closed-dates/{date}',
    );
    valid(
      await request(t.app).get('/api/admin/takeaway/sales-points').set(guest.auth),
      'GET',
      '/admin/takeaway/sales-points',
    );
  });
});
