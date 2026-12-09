// T041: Login og roller på frokost- og betalings-endpoints (FR-003, C11).
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buyLunch, newGuest, setupLunchTest } from '../helpers/lunch.js';
import { createUserWithToken } from '../helpers/users.js';

let ctx;
let t;
let owner;
let started;
let simStarted;

beforeAll(async () => {
  ctx = await setupLunchTest();
  t = ctx.t;
  owner = await newGuest(t);
  started = await buyLunch(ctx, owner.auth);
  const simOwner = await newGuest(t);
  simStarted = await buyLunch(ctx, simOwner.auth, { method: 'apple_pay' });
});

afterAll(async () => {
  await t?.close();
});

// Alle /api/lunch/* og /api/payments/* undtagen webhooket.
const endpoints = () => {
  const id = started.purchaseId;
  const sim = simStarted.checkout.simulatedPaymentId;
  return [
    ['get', '/api/lunch/menu'],
    ['post', '/api/lunch/purchases'],
    ['get', '/api/lunch/purchases/mine'],
    ['get', `/api/lunch/purchases/${id}`],
    ['post', `/api/lunch/purchases/${id}/verify`],
    ['get', `/api/lunch/purchases/${id}/checkout`],
    ['post', `/api/lunch/purchases/${id}/cancel`],
    ['get', '/api/payments/mine'],
    ['get', `/api/payments/${started.paymentId}`],
    ['get', `/api/payments/simulated/${sim}`],
    ['post', `/api/payments/simulated/${sim}/authorize`],
    ['post', `/api/payments/simulated/${sim}/decline`],
  ];
};

// Gæste-endpoints: frokost og den simulerede gateway.
const guestOnly = () =>
  endpoints().filter(([, path]) => path.startsWith('/api/lunch') || path.includes('/simulated/'));

describe('uden token', () => {
  it('giver 401 UNAUTHENTICATED på alle frokost- og betalings-endpoints', async () => {
    for (const [method, path] of endpoints()) {
      const res = await request(t.app)[method](path).set('Idempotency-Key', randomUUID()).send({});
      expect(res.status, `${method.toUpperCase()} ${path}`).toBe(401);
      expect(res.body.code).toBe('UNAUTHENTICATED');
    }
  });
});

describe('forkert rolle', () => {
  it.each(['staff', 'admin'])('%s på gæste-endpoints → 403 FORBIDDEN', async (role) => {
    const { auth } = await createUserWithToken(t.db, { role });
    for (const [method, path] of guestOnly()) {
      const call = request(t.app)[method](path);
      const res = await call.set(auth).set('Idempotency-Key', randomUUID()).send({});
      expect(res.status, `${role} ${method.toUpperCase()} ${path}`).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    }
  });
});

describe('ejerskab', () => {
  it('en anden gæsts køb → 404', async () => {
    const other = await newGuest(t);
    const id = started.purchaseId;
    for (const [method, path] of [
      ['get', `/api/lunch/purchases/${id}`],
      ['post', `/api/lunch/purchases/${id}/verify`],
      ['get', `/api/lunch/purchases/${id}/checkout`],
      ['post', `/api/lunch/purchases/${id}/cancel`],
      ['get', `/api/payments/${started.paymentId}`],
    ]) {
      const res = await request(t.app)[method](path).set(other.auth);
      expect(res.status, `${method.toUpperCase()} ${path}`).toBe(404);
    }
  });

  it('ejeren kan læse sin betaling', async () => {
    const res = await request(t.app).get(`/api/payments/${started.paymentId}`).set(owner.auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: started.paymentId,
      purpose: 'lunch',
      source: 'app',
      isTest: true,
    });
  });

  it('admin kan læse GET /api/payments/{id}', async () => {
    const { auth } = await createUserWithToken(t.db, { role: 'admin' });
    const res = await request(t.app).get(`/api/payments/${started.paymentId}`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(started.paymentId);
  });

  it('GET /api/payments/mine giver kun egne betalinger', async () => {
    const res = await request(t.app).get('/api/payments/mine').set(owner.auth);
    expect(res.status).toBe(200);
    expect(res.body.map((p) => p.id)).toEqual([started.paymentId]);
  });
});
