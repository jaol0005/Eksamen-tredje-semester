// T015: PaymentService.verify mod FakePaymentGateway (FR-007–FR-011, SC-003, C2, C10, C11).
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { createTestContext } from '../helpers.js';
import { PaymentService, PaymentHookRejected } from '../../src/modules/payments/payment.service.js';
import { query, withTransaction } from '../../src/db/index.js';

const ctx = createTestContext();
let service;
let hookCalls;
let hookBehaviour;

async function newPayment(amountOre = 6190) {
  const payment = await withTransaction((client) =>
    service.createPending(client, {
      userId: ctx.data.userIds['gaest.ekstern@madkastellet.test'],
      outletId: ctx.data.outletIds['HUB1/Kantinen'],
      purpose: 'lunch',
      guestType: 'external',
      method: 'card',
      amountOre,
    }),
  );
  const started = await service.start(payment.id, { description: 'Frokost', returnQuery: `purchaseId=${payment.id}` });
  return { ...payment, ...started };
}

beforeAll(() => {
  service = new PaymentService({
    gateway: ctx.gateway,
    gatewayName: 'fake',
    publicWebUrl: 'http://localhost:8080',
    publicApiUrl: 'http://localhost:8080/api',
    webhookAuth: 'x',
  });
  service.registerPurpose('lunch', {
    returnPath: '/lunch/return',
    onConfirmed: async (client, payment) => {
      if (hookBehaviour === 'db-timeout') {
        // Som når databasen ikke svarer inden for statement_timeout
        await client.query(`SET LOCAL statement_timeout = 50`);
        await client.query('SELECT pg_sleep(1)');
      }
      if (hookBehaviour === 'reject') throw new PaymentHookRejected('Bestillingen er ikke længere gyldig');
      hookCalls.push(payment.id);
    },
    onFailed: async () => {},
  });
});

beforeEach(async () => {
  await ctx.reset();
  hookCalls = [];
  hookBehaviour = null;
});

afterAll(() => ctx.close());

const status = async (id) => (await query(`SELECT status, failure_reason, charge_id FROM payments WHERE id = $1`, [id])).rows[0];

describe('PaymentService.verify', () => {
  it('bekræfter kun efter verificering hos Nets og trækker beløbet', async () => {
    const p = await newPayment();
    expect((await status(p.id)).status).toBe('pending');
    ctx.gateway.setOutcome(p.gatewayPaymentId, 'approved');
    const { payment } = await service.verify(p.id);
    expect(payment.status).toBe('confirmed');
    expect(hookCalls).toEqual([p.id]);
    expect(ctx.gateway.callsFor('charge')).toHaveLength(1);
    expect(ctx.gateway.callsFor('charge')[0].idempotencyKey).toBe(p.id);
  });

  it('en afvist betaling bliver failed/declined uden bekræftelse', async () => {
    const p = await newPayment();
    ctx.gateway.setOutcome(p.gatewayPaymentId, 'declined');
    await service.verify(p.id);
    expect(await status(p.id)).toMatchObject({ status: 'failed', failure_reason: 'declined' });
    expect(hookCalls).toEqual([]);
  });

  it('en annulleret betaling bliver failed/cancelled', async () => {
    const p = await newPayment();
    ctx.gateway.setOutcome(p.gatewayPaymentId, 'cancelled');
    await service.verify(p.id);
    expect(await status(p.id)).toMatchObject({ status: 'failed', failure_reason: 'cancelled' });
  });

  it('en afventende betaling forbliver pending', async () => {
    const p = await newPayment();
    const { payment } = await service.verify(p.id);
    expect(payment.status).toBe('pending');
    expect(ctx.gateway.callsFor('charge')).toHaveLength(0);
  });

  it('forkert beløb hos Nets afvises og frigives', async () => {
    const p = await newPayment();
    ctx.gateway.setOutcome(p.gatewayPaymentId, 'amount_mismatch');
    await service.verify(p.id);
    expect(await status(p.id)).toMatchObject({ status: 'failed', failure_reason: 'amount_mismatch' });
    expect(ctx.gateway.callsFor('cancel')).toHaveLength(1);
    expect(hookCalls).toEqual([]);
  });

  it('forkert reference hos Nets afvises', async () => {
    const p = await newPayment();
    ctx.gateway.setOutcome(p.gatewayPaymentId, 'reference_mismatch');
    await service.verify(p.id);
    expect((await status(p.id)).status).toBe('failed');
    expect(hookCalls).toEqual([]);
  });

  it('timeout fra Nets giver pending og ingen bekræftelse', async () => {
    const p = await newPayment();
    ctx.gateway.setOutcome(p.gatewayPaymentId, 'timeout');
    const result = await service.verify(p.id);
    expect(result.gatewayTimeout).toBe(true);
    expect((await status(p.id)).status).toBe('pending');
  });

  it('timeout ved oprettelse hos Nets giver failed/gateway_error og ingen bekræftelse', async () => {
    ctx.gateway.failCreate = 'timeout';
    await expect(newPayment()).rejects.toThrow();
    const { rows } = await query(`SELECT status, failure_reason FROM payments`);
    expect(rows).toEqual([{ status: 'failed', failure_reason: 'gateway_error' }]);
  });

  it('database, der ikke svarer midt i bekræftelsen, ruller tilbage – ingen confirmed', async () => {
    const p = await newPayment();
    ctx.gateway.setOutcome(p.gatewayPaymentId, 'approved');
    hookBehaviour = 'db-timeout';
    await expect(service.verify(p.id)).rejects.toMatchObject({ code: '57014' });
    expect((await status(p.id)).status).toBe('pending');
    // Næste verify gør arbejdet færdigt; charge er idempotent (samme Idempotency-Key).
    hookBehaviour = null;
    const { payment } = await service.verify(p.id);
    expect(payment.status).toBe('confirmed');
    expect(ctx.gateway.payments.get(p.gatewayPaymentId).chargedOre).toBe(6190);
  });

  it('10 samtidige verify() giver præcis én bekræftelse', async () => {
    const p = await newPayment();
    ctx.gateway.setOutcome(p.gatewayPaymentId, 'approved');
    const results = await Promise.all(Array.from({ length: 10 }, () => service.verify(p.id)));
    expect(results.every((r) => r.payment.status === 'confirmed')).toBe(true);
    expect(hookCalls).toEqual([p.id]);
    expect(ctx.gateway.payments.get(p.gatewayPaymentId).chargedOre).toBe(6190);
  });

  it('gentaget webhook ændrer intet efter bekræftelse', async () => {
    const p = await newPayment();
    ctx.gateway.setOutcome(p.gatewayPaymentId, 'approved');
    await service.verify(p.id);
    const before = await query(`SELECT confirmed_at FROM payments WHERE id = $1`, [p.id]);
    await service.verify(p.id);
    await service.verify(p.id);
    const after = await query(`SELECT confirmed_at FROM payments WHERE id = $1`, [p.id]);
    expect(after.rows[0].confirmed_at).toEqual(before.rows[0].confirmed_at);
    expect(hookCalls).toHaveLength(1);
  });

  it('et formål, der afviser betalingen, giver failed/rejected og refundering hos Nets', async () => {
    const p = await newPayment();
    ctx.gateway.setOutcome(p.gatewayPaymentId, 'approved');
    hookBehaviour = 'reject';
    const { payment } = await service.verify(p.id);
    expect(payment).toMatchObject({ status: 'failed', failure_reason: 'rejected' });
    expect(ctx.gateway.callsFor('refund')).toHaveLength(1);
  });

  it('sen bekræftelse af en udløbet betaling annulleres hos Nets', async () => {
    const p = await newPayment();
    await query(`UPDATE payments SET created_at = now() - interval '20 minutes' WHERE id = $1`, [p.id]);
    expect(await service.expirePending()).toBe(1);
    expect(await status(p.id)).toMatchObject({ status: 'failed', failure_reason: 'expired' });
    // Gæsten godkender alligevel på Nets' side bagefter
    ctx.gateway.payments.get(p.gatewayPaymentId).cancelledOre = 0;
    ctx.gateway.setOutcome(p.gatewayPaymentId, 'approved');
    ctx.gateway.calls = [];
    await service.verify(p.id);
    expect((await status(p.id)).status).toBe('failed');
    expect(ctx.gateway.callsFor('cancel')).toHaveLength(1);
    expect(hookCalls).toEqual([]);
  });

  it('jobbet bekræfter en gammel betaling, der faktisk er godkendt hos Nets, i stedet for at annullere den', async () => {
    const p = await newPayment();
    ctx.gateway.setOutcome(p.gatewayPaymentId, 'approved');
    await query(`UPDATE payments SET created_at = now() - interval '20 minutes' WHERE id = $1`, [p.id]);
    expect(await service.expirePending()).toBe(0);
    expect((await status(p.id)).status).toBe('confirmed');
  });

  it('jobbet er idempotent', async () => {
    const p = await newPayment();
    await query(`UPDATE payments SET created_at = now() - interval '20 minutes' WHERE id = $1`, [p.id]);
    expect(await service.expirePending()).toBe(1);
    expect(await service.expirePending()).toBe(0);
  });
});
