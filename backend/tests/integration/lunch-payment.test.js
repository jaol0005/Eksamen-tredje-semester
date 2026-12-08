// T026 (fase 1): frokostbetaling via Nets (FR-005, FR-007–FR-011, SC-003).
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { buyLunch, lunchBody } from './lunch-helpers.js';
import { query } from '../../src/db/index.js';

const ctx = createTestContext();
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

describe('frokostbetaling', () => {
  it('godkendt hos Nets → confirmed først efter verify', async () => {
    const { started, gatewayPaymentId } = await buyLunch(ctx, USERS.external, { verify: false });
    expect(started).toMatchObject({ amountOre: 6190, checkoutUrl: expect.stringContaining(gatewayPaymentId) });
    // Uden verify er købet ikke bekræftet, selv om Nets har reserveret beløbet
    const before = await ctx.as(USERS.external).get(`/api/lunch/purchases/${started.purchaseId}`);
    expect(before.body.status).toBe('pending');
    const after = await ctx.as(USERS.external).post(`/api/lunch/purchases/${started.purchaseId}/verify`);
    expect(after.body).toMatchObject({ status: 'confirmed', canShowReceipt: true, isTest: true });
  });

  it.each([['declined'], ['cancelled']])('%s → failed med årsag og ingen bekræftelse', async (outcome) => {
    const { verified } = await buyLunch(ctx, USERS.external, { outcome });
    expect(verified.body).toMatchObject({ status: 'failed', failureReason: outcome, canShowReceipt: false });
  });

  it('afventende og timeout → pending uden bekræftelse', async () => {
    const pending = await buyLunch(ctx, USERS.external, { outcome: 'pending' });
    expect(pending.verified.body.status).toBe('pending');
    const timeout = await buyLunch(ctx, USERS.internal, { outcome: 'timeout' });
    expect(timeout.verified.status).toBe(200);
    expect(timeout.verified.body.status).toBe('pending');
  });

  it('nyt forsøg inden for 15 min genbruger den afventende betaling (200)', async () => {
    const first = await buyLunch(ctx, USERS.external, { outcome: 'pending', verify: false });
    const second = await ctx.as(USERS.external).post('/api/lunch/purchases').send(lunchBody(ctx));
    expect(second.status).toBe(200);
    expect(second.body.purchaseId).toBe(first.started.purchaseId);
    expect(ctx.gateway.callsFor('create')).toHaveLength(1);
    // Et andet salgssted giver en ny betaling
    const other = await ctx
      .as(USERS.external)
      .post('/api/lunch/purchases')
      .send(lunchBody(ctx, { outletId: ctx.data.outletIds['HUB1/Kayīs'] }));
    expect(other.status).toBe(201);
  });

  it('gentagne og samtidige bekræftelser → én lunch_purchases og én confirmed', async () => {
    const { started, gatewayPaymentId } = await buyLunch(ctx, USERS.external, { verify: false });
    await Promise.all([
      ...Array.from({ length: 6 }, () => ctx.as(USERS.external).post(`/api/lunch/purchases/${started.purchaseId}/verify`)),
      ctx
        .api()
        .post('/api/payments/webhooks/nets')
        .set('Authorization', 'test-webhook-auth')
        .send({ data: { paymentId: gatewayPaymentId } }),
    ]);
    expect((await query(`SELECT count(*) AS n FROM lunch_purchases`)).rows[0].n).toBe(1);
    expect((await query(`SELECT count(*) AS n FROM payments WHERE status = 'confirmed'`)).rows[0].n).toBe(1);
    expect(ctx.gateway.payments.get(gatewayPaymentId).chargedOre).toBe(6190);
  });

  it('et deaktiveret salgssted giver 409, et ukendt produkt 404', async () => {
    await query(`UPDATE outlets SET active = false WHERE id = $1`, [ctx.data.outletIds['HUB1/Kantinen']]);
    expect((await ctx.as(USERS.external).post('/api/lunch/purchases').send(lunchBody(ctx))).status).toBe(409);
    const res = await ctx
      .as(USERS.external)
      .post('/api/lunch/purchases')
      .send(lunchBody(ctx, { outletId: ctx.data.outletIds['HUB2/Kantinen'], productId: '00000000-0000-4000-8000-000000000000' }));
    expect(res.status).toBe(404);
  });

  it('Nets kan ikke oprette betalingen → 502; timeout → 504', async () => {
    ctx.gateway.failCreate = 'error';
    expect((await ctx.as(USERS.external).post('/api/lunch/purchases').send(lunchBody(ctx))).status).toBe(502);
    ctx.gateway.failCreate = 'timeout';
    expect((await ctx.as(USERS.internal).post('/api/lunch/purchases').send(lunchBody(ctx))).status).toBe(504);
  });
});
