// Fase 2 T021, T037, T046 og T053: Adgang til takeaways endpoints (FR-032, C7, C11, R8).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MONDAY, createOrder, newGuest, setupTakeawayTest } from '../helpers/takeaway.js';

let ctx;
let t;
let order;
let owner;

beforeAll(async () => {
  ctx = await setupTakeawayTest();
  t = ctx.t;
  owner = await newGuest(t);
  order = await createOrder(ctx, owner.auth);
});

afterAll(async () => {
  await t?.close();
});

const ID = '00000000-0000-4000-8000-000000000000';
const call = (method, url, auth) => {
  const req = request(t.app)[method](`/api${url}`);
  if (auth) req.set(auth);
  return req.send({});
};

const guestOps = () => [
  ['get', '/takeaway/pickup-options'],
  ['get', '/takeaway/menu'],
  ['post', '/takeaway/orders'],
  ['get', '/takeaway/orders/mine'],
  ['get', `/takeaway/orders/${order.orderId}`],
  ['post', `/takeaway/orders/${order.orderId}/verify`],
  ['get', `/takeaway/orders/${order.orderId}/checkout`],
  ['post', `/takeaway/orders/${order.orderId}/cancel`],
];
const staffOps = () => [
  ['get', `/staff/takeaway/overview?hubId=${ctx.hubIds.HUB1}`],
  ['post', `/staff/takeaway/orders/${order.orderId}/ready`],
  ['post', `/staff/takeaway/orders/${order.orderId}/collect`],
  ['post', `/staff/takeaway/orders/${order.orderId}/undo`],
  ['put', `/staff/takeaway/sales-points/${ctx.kantine.HUB1}/sold-out/${ctx.products.Sprout}`],
  ['delete', `/staff/takeaway/sales-points/${ctx.kantine.HUB1}/sold-out/${ctx.products.Sprout}`],
];
const adminOps = () => [
  ['get', '/admin/takeaway/sales-points'],
  ['put', `/admin/takeaway/sales-points/${ctx.kantine.HUB1}/settings`],
  ['put', `/admin/takeaway/sales-points/${ctx.kantine.HUB1}/offerings`],
  ['post', `/admin/takeaway/sales-points/${ctx.kantine.HUB1}/closed-dates`],
  ['delete', `/admin/takeaway/sales-points/${ctx.kantine.HUB1}/closed-dates/${MONDAY}`],
];

describe('uden token', () => {
  it('alle 19 takeaway-operationer → 401 UNAUTHENTICATED', async () => {
    const ops = [...guestOps(), ...staffOps(), ...adminOps()];
    expect(ops).toHaveLength(19);
    for (const [method, url] of ops) {
      const res = await call(method, url);
      expect(res.status, `${method} ${url}`).toBe(401);
      expect(res.body.code).toBe('UNAUTHENTICATED');
    }
  });
});

describe('forkert rolle → 403 FORBIDDEN', () => {
  it.each(['staff', 'admin'])('%s på gæstens operationer', async (role) => {
    const { auth } = await newGuest(t, { role });
    for (const [method, url] of guestOps()) {
      const res = await call(method, url, auth);
      expect(res.status, `${role} ${method} ${url}`).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    }
  });

  it.each(['guest', 'admin'])('%s på personalets operationer', async (role) => {
    const { auth } = await newGuest(t, { role });
    for (const [method, url] of staffOps()) {
      expect((await call(method, url, auth)).status, `${role} ${method} ${url}`).toBe(403);
    }
  });

  it.each(['guest', 'staff'])('%s på admins operationer', async (role) => {
    const { auth } = await newGuest(t, { role });
    for (const [method, url] of adminOps()) {
      expect((await call(method, url, auth)).status, `${role} ${method} ${url}`).toBe(403);
    }
  });
});

describe('en anden gæsts bestilling', () => {
  it('→ 404 på GET, verify, checkout og cancel', async () => {
    const other = await newGuest(t);
    for (const [method, url] of guestOps().slice(4)) {
      expect((await call(method, url, other.auth)).status, `${method} ${url}`).toBe(404);
    }
    expect((await call('get', `/takeaway/orders/${ID}`, other.auth)).status).toBe(404);
  });
});
