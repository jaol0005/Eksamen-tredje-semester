// T038 (fase 1): betalingsskærmen (FR-008, FR-013, FR-016, C3).
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { buyLunch } from './lunch-helpers.js';
import { query } from '../../src/db/index.js';
import { danishDate } from '../../src/lib/time.js';
import { dailyTheme } from '../../src/lib/daily-theme.js';

const ctx = createTestContext();
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

describe('betalingsskærm', () => {
  it('bekræftet i dag → 200 med Testbetaling, dato, HUB, salgssted og dagens tema', async () => {
    const { started } = await buyLunch(ctx, USERS.external, { body: { outletId: ctx.data.outletIds['HUB1/Kayīs'] } });
    const res = await ctx.as(USERS.external).get(`/api/lunch/purchases/${started.purchaseId}/receipt`);
    expect(res.status).toBe(200);
    const today = danishDate();
    expect(res.body).toMatchObject({
      isTest: true,
      label: 'Testbetaling',
      serviceDate: today,
      hub: 'HUB1',
      outlet: 'Kayīs',
      productName: 'Frokost',
      theme: dailyTheme(today, process.env.DAILY_THEME_SECRET),
    });
  });

  it('pending og failed → 409', async () => {
    const pending = await buyLunch(ctx, USERS.external, { outcome: 'pending' });
    const failed = await buyLunch(ctx, USERS.internal, { outcome: 'declined' });
    const r1 = await ctx.as(USERS.external).get(`/api/lunch/purchases/${pending.started.purchaseId}/receipt`);
    const r2 = await ctx.as(USERS.internal).get(`/api/lunch/purchases/${failed.started.purchaseId}/receipt`);
    expect([r1.status, r2.status]).toEqual([409, 409]);
    expect(r1.body.code).toBe('PAYMENT_NOT_CONFIRMED');
  });

  it('køb fra i går → 410 og canShowReceipt = false i mine', async () => {
    const { started } = await buyLunch(ctx, USERS.external);
    await query(`UPDATE lunch_purchases SET service_date = service_date - 1`);
    expect((await ctx.as(USERS.external).get(`/api/lunch/purchases/${started.purchaseId}/receipt`)).status).toBe(410);
    const mine = await ctx.as(USERS.external).get('/api/lunch/purchases/mine');
    expect(mine.body[0]).toMatchObject({ status: 'confirmed', canShowReceipt: false });
  });

  it('mine viser nyeste først med status', async () => {
    await buyLunch(ctx, USERS.external, { outcome: 'declined' });
    await buyLunch(ctx, USERS.external);
    const mine = await ctx.as(USERS.external).get('/api/lunch/purchases/mine');
    expect(mine.body.map((p) => [p.status, p.canShowReceipt])).toEqual([
      ['confirmed', true],
      ['failed', false],
    ]);
  });
});
