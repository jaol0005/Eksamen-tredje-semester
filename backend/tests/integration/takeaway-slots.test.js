// T027: afhentningstidspunkter (FR-005, FR-006, FR-027; research.md R4).
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { freezeTime, orderBody } from './takeaway-helpers.js';
import { query } from '../../src/db/index.js';

const ctx = createTestContext();
beforeEach(async () => {
  await ctx.reset();
  freezeTime();
});
afterEach(() => vi.useRealTimers());
afterAll(() => ctx.close());

const outlet = () => ctx.data.outletIds['HUB2/Kantinen'];

describe('GET /api/takeaway/slots', () => {
  it('giver intervaller á 15 min fra 15.00 til 16.45 i UTC', async () => {
    const res = await ctx.as(USERS.external).get(`/api/takeaway/slots?outletId=${outlet()}&date=2026-12-14`);
    expect(res.status).toBe(200);
    expect(res.body.cutoffPassed).toBe(false);
    expect(res.body.slots[0]).toBe('2026-12-14T14:00:00.000Z');
    expect(res.body.slots).toHaveLength(8);
    expect(res.body.slots.at(-1)).toBe('2026-12-14T15:45:00.000Z');
  });

  it('efter fristen kl. 14.00 er der ingen tider i dag, men i morgen', async () => {
    freezeTime(new Date('2026-12-14T13:05:00Z')); // 14.05 dansk tid
    const today = await ctx.as(USERS.external).get(`/api/takeaway/slots?outletId=${outlet()}&date=2026-12-14`);
    expect(today.body).toMatchObject({ cutoffPassed: true, slots: [] });
    const tomorrow = await ctx.as(USERS.external).get(`/api/takeaway/slots?outletId=${outlet()}&date=2026-12-15`);
    expect(tomorrow.body.slots).toHaveLength(8);
  });

  it('lukkede dage og dage uden for horisonten har ingen tider', async () => {
    const saturday = await ctx.as(USERS.external).get(`/api/takeaway/slots?outletId=${outlet()}&date=2026-12-19`);
    expect(saturday.body.slots).toEqual([]);
    // 5 åbningsdage efter mandag 14/12 er tirsdag–mandag 21/12; tirsdag 22/12 er for langt fremme
    const inside = await ctx.as(USERS.external).get(`/api/takeaway/slots?outletId=${outlet()}&date=2026-12-21`);
    expect(inside.body.slots).toHaveLength(8);
    const outside = await ctx.as(USERS.external).get(`/api/takeaway/slots?outletId=${outlet()}&date=2026-12-22`);
    expect(outside.body.slots).toEqual([]);
  });

  it('sommertid: kl. 15.00 i september er 13.00 UTC', async () => {
    freezeTime(new Date('2026-09-14T08:00:00Z'));
    const res = await ctx.as(USERS.external).get(`/api/takeaway/slots?outletId=${outlet()}&date=2026-09-14`);
    expect(res.body.slots[0]).toBe('2026-09-14T13:00:00.000Z');
  });

  it('ugyldig dato giver 400', async () => {
    const res = await ctx.as(USERS.external).get(`/api/takeaway/slots?outletId=${outlet()}&date=14-12-2026`);
    expect(res.status).toBe(400);
  });
});

describe('validering af pickupAt ved bestilling', () => {
  const post = (body) => ctx.as(USERS.external).post('/api/takeaway/orders').send(orderBody(ctx, body));

  it('et tidspunkt, der ikke er et interval, giver 400', async () => {
    const res = await post({ pickupAt: '2026-12-14T14:07:00.000Z' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_PICKUP_TIME');
  });

  it('et passeret tidspunkt giver 409', async () => {
    // Fristen sættes til 16.00, så kl. 15.40 er før fristen, men efter 15.30
    await query(`UPDATE takeaway_settings SET order_cutoff = '16:00' WHERE outlet_id = $1`, [outlet()]);
    freezeTime(new Date('2026-12-14T14:40:00Z'));
    const res = await post({ pickupAt: '2026-12-14T14:30:00.000Z' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PICKUP_TIME_PASSED');
    const slots = await ctx.as(USERS.external).get(`/api/takeaway/slots?outletId=${outlet()}&date=2026-12-14`);
    expect(slots.body.slots[0]).toBe('2026-12-14T14:45:00.000Z');
  });

  it('efter fristen for i dag giver 409', async () => {
    freezeTime(new Date('2026-12-14T13:30:00Z')); // 14.30 dansk tid
    const res = await post();
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ORDER_CUTOFF_PASSED');
  });

  it('en lukket dag giver 400', async () => {
    const res = await post({ pickupAt: '2026-12-19T14:30:00.000Z' });
    expect(res.status).toBe(400);
  });

  it('uden for horisonten giver 400', async () => {
    const res = await post({ pickupAt: '2026-12-22T14:30:00.000Z' });
    expect(res.status).toBe(400);
  });
});
