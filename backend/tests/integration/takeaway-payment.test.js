// T028: betaling af takeaway via den fælles PaymentService (FR-009–FR-012, SC-002, C2, C9).
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { freezeTime, orderBody, placeOrder } from './takeaway-helpers.js';
import { query } from '../../src/db/index.js';

const ctx = createTestContext();
beforeEach(async () => {
  await ctx.reset();
  freezeTime();
});
afterEach(() => vi.useRealTimers());
afterAll(() => ctx.close());

const orderStatus = async (id) =>
  (
    await query(
      `SELECT o.status, p.status AS payment_status FROM takeaway_orders o JOIN payments p ON p.id = o.payment_id WHERE o.id = $1`,
      [id],
    )
  ).rows[0];

describe('takeaway-betaling', () => {
  it('godkendt hos Nets → paid efter verify, med ordrenummer T-001', async () => {
    const { order, verified } = await placeOrder(ctx, USERS.external);
    expect(order.orderNumber).toBe('T-001');
    expect(order.checkoutUrl).toMatch(/fake-gateway\/checkout/);
    expect(verified.status).toBe(200);
    expect(verified.body).toMatchObject({ status: 'paid', checkoutUrl: null });
    expect(await orderStatus(order.id)).toEqual({ status: 'paid', payment_status: 'confirmed' });
  });

  it('betalt bestilling viser dagens visuelle udtryk (fase 1); afventende og afviste gør ikke', async () => {
    const paid = await placeOrder(ctx, USERS.external);
    expect(paid.verified.body.theme).toMatchObject({ date: '2026-12-14', symbol: expect.any(String) });
    expect(paid.verified.body.theme.colors).toHaveLength(3);
    const pending = await placeOrder(ctx, USERS.external, { outcome: 'pending' });
    expect(pending.verified.body.theme).toBeNull();
    const declined = await placeOrder(ctx, USERS.external, { outcome: 'declined' });
    expect(declined.verified.body.theme).toBeNull();
  });

  it('dagens visuelle udtryk vises kun på afhentningsdagen, ikke før eller efter (T072)', async () => {
    const { order } = await placeOrder(ctx, USERS.external, { body: { pickupAt: '2026-12-15T14:30:00.000Z' } });
    const get = async () => (await ctx.as(USERS.external).get(`/api/takeaway/orders/${order.id}`)).body;
    expect((await get()).theme).toBeNull(); // bestilt mandag til tirsdag
    vi.setSystemTime(new Date('2026-12-15T09:00:00Z'));
    expect((await get()).theme).toMatchObject({ date: '2026-12-15' });
    vi.setSystemTime(new Date('2026-12-16T09:00:00Z'));
    expect((await get()).theme).toBeNull(); // en gammel bekræftelse ligner ikke en fra i dag
  });

  it('ordrenumre er fortløbende pr. salgssted og dag', async () => {
    const a = await placeOrder(ctx, USERS.external);
    const b = await placeOrder(ctx, USERS.internal);
    const c = await placeOrder(ctx, USERS.external, { body: { outletId: ctx.data.outletIds['HUB1/Kantinen'] } });
    expect([a.order.orderNumber, b.order.orderNumber, c.order.orderNumber]).toEqual(['T-001', 'T-002', 'T-001']);
  });

  it.each([['declined'], ['cancelled']])('%s hos Nets → failed og ingen betaling', async (outcome) => {
    const { order, verified } = await placeOrder(ctx, USERS.external, { outcome });
    expect(verified.body.status).toBe('failed');
    expect(verified.body.failureReason).toBe(outcome);
    expect(await orderStatus(order.id)).toEqual({ status: 'failed', payment_status: 'failed' });
  });

  it('afventende hos Nets → pending_payment', async () => {
    const { verified } = await placeOrder(ctx, USERS.external, { outcome: 'pending' });
    expect(verified.body.status).toBe('pending_payment');
  });

  it('timeout fra Nets ved verify → 504 og bestillingen afventer stadig', async () => {
    const { order } = await placeOrder(ctx, USERS.external, { outcome: 'timeout', verify: false });
    const res = await ctx.as(USERS.external).post(`/api/takeaway/orders/${order.id}/verify`);
    expect(res.status).toBe(504);
    expect(res.body.code).toBe('GATEWAY_TIMEOUT');
    expect((await orderStatus(order.id)).status).toBe('pending_payment');
  });

  it('timeout fra Nets ved oprettelse → 504 og bestillingen er ikke gennemført', async () => {
    ctx.gateway.failCreate = 'timeout';
    const res = await ctx.as(USERS.external).post('/api/takeaway/orders').send(orderBody(ctx));
    expect(res.status).toBe(504);
    const { rows } = await query(`SELECT status FROM takeaway_orders`);
    expect(rows).toEqual([{ status: 'failed' }]);
  });

  it('gentagne og samtidige bekræftelser giver én betaling og én betalt bestilling', async () => {
    const { order, gatewayPaymentId } = await placeOrder(ctx, USERS.external, { verify: false });
    const calls = Array.from({ length: 8 }, () => ctx.as(USERS.external).post(`/api/takeaway/orders/${order.id}/verify`));
    calls.push(
      ctx
        .api()
        .post('/api/payments/webhooks/nets')
        .set('Authorization', 'test-webhook-auth')
        .send({ data: { paymentId: gatewayPaymentId } }),
    );
    const results = await Promise.all(calls);
    expect(results.every((r) => r.status === 200)).toBe(true);
    const { rows } = await query(`SELECT status, paid_at FROM takeaway_orders`);
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('paid');
    expect((await query(`SELECT count(*) AS n FROM payments WHERE status = 'confirmed'`)).rows[0].n).toBe(1);
    expect(ctx.gateway.payments.get(gatewayPaymentId).chargedOre).toBe(8000);
  });

  it('sen bekræftelse af en bestilling, der allerede er failed, frigives hos Nets og bliver ikke paid', async () => {
    const { order, gatewayPaymentId } = await placeOrder(ctx, USERS.external, { outcome: 'pending', verify: false });
    // Jobbet for afventende betalinger opgiver bestillingen efter 15 min
    await query(`UPDATE payments SET created_at = now() - interval '20 minutes'`);
    await ctx.paymentService.expirePending();
    expect(await orderStatus(order.id)).toEqual({ status: 'failed', payment_status: 'failed' });
    // Gæsten godkender alligevel bagefter
    ctx.gateway.payments.get(gatewayPaymentId).cancelledOre = 0;
    ctx.gateway.setOutcome(gatewayPaymentId, 'approved');
    ctx.gateway.calls = [];
    const res = await ctx.as(USERS.external).post(`/api/takeaway/orders/${order.id}/verify`);
    expect(res.body.status).toBe('failed');
    expect(ctx.gateway.callsFor('cancel')).toHaveLength(1);
    expect((await orderStatus(order.id)).status).toBe('failed');
  });

  it('en fejl midt i bekræftelsen ruller både betaling og bestilling tilbage', async () => {
    const { order } = await placeOrder(ctx, USERS.external, { verify: false });
    // Simulér at databasen fejler i bestillingens del af transaktionen
    await query(
      `CREATE OR REPLACE FUNCTION fail_paid() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'simuleret databasefejl'; END $$ LANGUAGE plpgsql`,
    );
    await query(
      `CREATE TRIGGER fail_paid BEFORE UPDATE OF status ON takeaway_orders FOR EACH ROW WHEN (NEW.status = 'paid') EXECUTE FUNCTION fail_paid()`,
    );
    try {
      const res = await ctx.as(USERS.external).post(`/api/takeaway/orders/${order.id}/verify`);
      expect(res.status).toBe(500);
      expect(await orderStatus(order.id)).toEqual({ status: 'pending_payment', payment_status: 'pending' });
    } finally {
      await query(`DROP TRIGGER fail_paid ON takeaway_orders; DROP FUNCTION fail_paid()`);
    }
    // Næste verify gør arbejdet færdigt
    const again = await ctx.as(USERS.external).post(`/api/takeaway/orders/${order.id}/verify`);
    expect(again.body.status).toBe('paid');
  });

  it('nets-betalingen har purpose takeaway, Testbetaling og simuleret wallet', async () => {
    await placeOrder(ctx, USERS.external, { body: { paymentMethod: 'mobilepay' } });
    const { rows } = await query(`SELECT purpose, method, method_simulated, is_test, source FROM payments`);
    expect(rows).toEqual([{ purpose: 'takeaway', method: 'mobilepay', method_simulated: true, is_test: true, source: 'app' }]);
  });
});
