// T050 og T051: klar, udleveret og "Ikke afhentet" (FR-020, FR-021; research.md R6).
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { freezeTime, placeOrder } from './takeaway-helpers.js';
import { query } from '../../src/db/index.js';

const ctx = createTestContext();
beforeEach(async () => {
  await ctx.reset();
  freezeTime();
});
afterEach(() => vi.useRealTimers());
afterAll(() => ctx.close());

const post = (email, id, action) => ctx.as(email).post(`/api/staff/takeaway/orders/${id}/${action}`);

describe('klar og udleveret', () => {
  it('paid → ready → handed_out; nyt "udleveret" giver 409', async () => {
    const { order } = await placeOrder(ctx, USERS.external);
    const ready = await post(USERS.staff2, order.id, 'ready');
    expect(ready.status).toBe(200);
    expect(ready.body.status).toBe('ready');
    const handed = await post(USERS.staff2, order.id, 'handed-out');
    expect(handed.body.status).toBe('handed_out');
    const again = await post(USERS.staff2, order.id, 'handed-out');
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('ALREADY_HANDED_OUT');
  });

  it('udleveret direkte fra paid er tilladt', async () => {
    const { order } = await placeOrder(ctx, USERS.external);
    expect((await post(USERS.staff2, order.id, 'handed-out')).body.status).toBe('handed_out');
  });

  it('samtidige "udleveret" giver præcis én udlevering', async () => {
    const { order } = await placeOrder(ctx, USERS.external);
    const results = await Promise.all(Array.from({ length: 6 }, () => post(USERS.staff2, order.id, 'handed-out')));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(5);
  });

  it('en ubetalt bestilling kan ikke markeres (404); andet salgssted giver 403', async () => {
    const pending = await placeOrder(ctx, USERS.external, { outcome: 'pending' });
    expect((await post(USERS.staff2, pending.order.id, 'ready')).status).toBe(404);
    const paid = await placeOrder(ctx, USERS.external);
    expect((await post(USERS.staff1, paid.order.id, 'ready')).status).toBe(403);
    expect((await post(USERS.external, paid.order.id, 'ready')).status).toBe(403);
  });
});

describe('job for "Ikke afhentet" og afventende betalinger', () => {
  it('paid/ready efter dagens afhentningstid → not_collected; handed_out røres ikke; idempotent', async () => {
    const a = await placeOrder(ctx, USERS.external);
    const b = await placeOrder(ctx, USERS.internal);
    const c = await placeOrder(ctx, USERS.external);
    await post(USERS.staff2, b.order.id, 'ready');
    await post(USERS.staff2, c.order.id, 'handed-out');
    const svc = ctx.modules.takeaway.service;
    expect(await svc.markNotCollected(new Date('2026-12-14T15:59:00Z'))).toBe(0); // 16.59 – stadig åbent
    expect(await svc.markNotCollected(new Date('2026-12-14T16:00:00Z'))).toBe(2); // 17.00 – lukket
    expect(await svc.markNotCollected(new Date('2026-12-14T16:05:00Z'))).toBe(0);
    const { rows } = await query(`SELECT id, status FROM takeaway_orders ORDER BY daily_number`);
    expect(rows.map((r) => r.status)).toEqual(['not_collected', 'not_collected', 'handed_out']);
    expect(rows[0].id).toBe(a.order.id);
  });

  it('en takeaway-betaling, som fase 1-jobbet annullerer efter 15 min, giver bestillingen status failed', async () => {
    const { order } = await placeOrder(ctx, USERS.external, { outcome: 'pending', verify: false });
    await query(`UPDATE payments SET created_at = now() - interval '16 minutes'`);
    expect(await ctx.paymentService.expirePending()).toBe(1);
    expect(await ctx.paymentService.expirePending()).toBe(0);
    const mine = await ctx.as(USERS.external).get(`/api/takeaway/orders/${order.id}`);
    expect(mine.body).toMatchObject({ status: 'failed', failureReason: 'expired' });
  });
});
