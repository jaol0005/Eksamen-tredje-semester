// T038: Menu og køb af frokost (FR-006–FR-010, FR-014, FR-015, FR-017, FR-029, SC-007, C11).
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buyLunch, countRows, newGuest, postPurchase, setupLunchTest } from '../helpers/lunch.js';

let ctx;
let t;

beforeAll(async () => {
  ctx = await setupLunchTest({ config: { NETS_TIMEOUT_MS: '300' } });
  t = ctx.t;
});

afterAll(async () => {
  await t?.close();
});

beforeEach(() => t.fake.reset());

describe('GET /api/lunch/menu', () => {
  it('bruger standard-HUB uden hubId og giver ét element pr. aktivt salgssted med Frokost til 6190 øre for en ekstern gæst', async () => {
    const { auth } = await newGuest(t);
    const res = await request(t.app).get('/api/lunch/menu').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.hub.code).toBe('HUB1');
    expect(res.body.guestType).toBe('external');
    expect(res.body.salesPoints.map((s) => s.salesPoint.name).sort()).toEqual(
      ['Kantinen', 'Kayīs', 'Madboderne'].sort(),
    );
    for (const sp of res.body.salesPoints) {
      expect(sp.items).toEqual([
        expect.objectContaining({ kind: 'lunch', name: 'Frokost', priceOre: 6190 }),
      ]);
    }
  });

  it('viser metoderne med "(simuleret)" ved simulerede kanaler', async () => {
    const { auth } = await newGuest(t);
    const res = await request(t.app).get('/api/lunch/menu').set(auth);
    expect(res.body.paymentMethods).toEqual([
      { method: 'card', label: 'Kort', channel: 'nets_test' },
      { method: 'mobilepay', label: 'MobilePay (simuleret)', channel: 'simulated' },
      { method: 'apple_pay', label: 'Apple Pay (simuleret)', channel: 'simulated' },
    ]);
  });

  it('med hubId vises den HUB i stedet', async () => {
    const { auth } = await newGuest(t);
    const res = await request(t.app)
      .get('/api/lunch/menu')
      .query({ hubId: ctx.hubIds.HUB2 })
      .set(auth);
    expect(res.status).toBe(200);
    expect(res.body.hub.code).toBe('HUB2');
    expect(res.body.salesPoints).toHaveLength(1);
  });

  it('uden standard-HUB og uden hubId → 404 med besked om at vælge HUB', async () => {
    const { auth } = await newGuest(t, { defaultHubId: null });
    const res = await request(t.app).get('/api/lunch/menu').set(auth);
    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/standard-HUB/);
  });
});

describe('POST /api/lunch/purchases', () => {
  it('uden headeren Idempotency-Key → 400', async () => {
    const { auth } = await newGuest(t);
    const res = await postPurchase(
      t,
      auth,
      { salesPointId: ctx.salesPointId, productId: ctx.lunchId, method: 'card' },
      null,
    );
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('samme nøgle to gange → 200 med samme køb og 1 betaling', async () => {
    const { user, auth } = await newGuest(t);
    const key = randomUUID();
    const body = { salesPointId: ctx.salesPointId, productId: ctx.lunchId, method: 'card' };
    const first = await postPurchase(t, auth, body, key);
    const second = await postPurchase(t, auth, body, key);
    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.purchaseId).toBe(first.body.purchaseId);
    expect(second.body.paymentId).toBe(first.body.paymentId);
    expect(await countRows(t.db, 'payments', 'user_id = $1', [user.id])).toBe(1);
    expect(t.fake.calls.createPayment).toHaveLength(1);
  });

  it('en anden afventende frokostbetaling og en ny nøgle → 409 PAYMENT_PENDING med pendingPurchaseId', async () => {
    const { user, auth } = await newGuest(t);
    const first = await buyLunch(ctx, auth);
    const res = await postPurchase(t, auth, {
      salesPointId: ctx.salesPointId,
      productId: ctx.lunchId,
      method: 'card',
    });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PAYMENT_PENDING');
    expect(res.body.pendingPurchaseId).toBe(first.purchaseId);
    expect(await countRows(t.db, 'payments', 'user_id = $1', [user.id])).toBe(1);
  });

  it('samtidige køb med forskellige nøgler giver højst én afventende betaling', async () => {
    const { user, auth } = await newGuest(t);
    const body = { salesPointId: ctx.salesPointId, productId: ctx.lunchId, method: 'card' };
    const results = await Promise.all([1, 2, 3].map(() => postPurchase(t, auth, body)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(2);
    expect(await countRows(t.db, 'payments', 'user_id = $1', [user.id])).toBe(1);
  });

  it('en afventende takeaway-betaling blokerer ikke et frokostkøb (plan2.md K4)', async () => {
    const { user, auth } = await newGuest(t);
    // Fase 2 tilføjer purpose = 'takeaway' med en migration. Her udvides reglen kun i testdatabasen.
    await t.db.query(`ALTER TABLE payments DROP CONSTRAINT payments_purpose_check`);
    await t.db.query(
      `ALTER TABLE payments ADD CONSTRAINT payments_purpose_check CHECK (purpose IN ('lunch', 'takeaway'))`,
    );
    await t.db.query(
      `INSERT INTO payments (user_id, sales_point_id, purpose, guest_type, method, channel, amount_ore, idempotency_key)
       VALUES ($1, $2, 'takeaway', 'external', 'card', 'nets_test', 4500, $3)`,
      [user.id, ctx.salesPointId, randomUUID()],
    );
    const res = await postPurchase(t, auth, {
      salesPointId: ctx.salesPointId,
      productId: ctx.lunchId,
      method: 'card',
    });
    expect(res.status).toBe(201);
  });

  it.each(['price', 'amount', 'amountOre', 'guestType'])(
    '%s i body → 400 og 0 nye betalinger',
    async (field) => {
      const { user, auth } = await newGuest(t);
      const res = await postPurchase(t, auth, {
        salesPointId: ctx.salesPointId,
        productId: ctx.lunchId,
        method: 'card',
        [field]: field === 'guestType' ? 'internal' : 1,
      });
      expect(res.status).toBe(400);
      expect(res.body.details).toEqual([expect.objectContaining({ field })]);
      expect(await countRows(t.db, 'payments', 'user_id = $1', [user.id])).toBe(0);
    },
  );

  it('et deaktiveret salgssted → 409 INACTIVE', async () => {
    const { auth } = await newGuest(t);
    const inactive = ctx.hub1SalesPoints[2].id;
    await t.db.query(`UPDATE sales_points SET active = false WHERE id = $1`, [inactive]);
    try {
      const res = await postPurchase(t, auth, {
        salesPointId: inactive,
        productId: ctx.lunchId,
        method: 'card',
      });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('INACTIVE');
    } finally {
      await t.db.query(`UPDATE sales_points SET active = true WHERE id = $1`, [inactive]);
    }
  });

  it('gemmer salgssted, gæstetype, metode, kanal, beløb, source = app og is_test = true', async () => {
    const { user, auth } = await newGuest(t);
    const started = await buyLunch(ctx, auth);
    expect(started).toMatchObject({ amountOre: 6190, method: 'card', channel: 'nets_test' });
    const { rows } = await t.db.query(`SELECT * FROM payments WHERE id = $1`, [started.paymentId]);
    expect(rows[0]).toMatchObject({
      user_id: user.id,
      sales_point_id: ctx.salesPointId,
      purpose: 'lunch',
      guest_type: 'external',
      method: 'card',
      channel: 'nets_test',
      amount_ore: 6190,
      source: 'app',
      is_test: true,
      status: 'pending',
    });
    expect(
      await countRows(t.db, 'lunch_purchases', 'id = $1 AND payment_id = $2', [
        started.purchaseId,
        started.paymentId,
      ]),
    ).toBe(1);
  });

  it('apple_pay giver altid channel = simulated, og mobilepay giver simulated, når MOBILEPAY_MODE=simulated', async () => {
    for (const method of ['apple_pay', 'mobilepay']) {
      const { auth } = await newGuest(t);
      const started = await buyLunch(ctx, auth, { method });
      expect(started.channel).toBe('simulated');
      expect(started.checkout.type).toBe('simulated');
      expect(started.checkout.simulatedPaymentId).toBeTruthy();
    }
  });

  it('checkout.banners indeholder TESTMILJØ og "Nets testmiljø" eller "Simuleret"', async () => {
    const card = await buyLunch(ctx, (await newGuest(t)).auth);
    expect(card.checkout.banners).toEqual(['TESTMILJØ – ingen rigtige penge', 'Nets testmiljø']);
    const apple = await buyLunch(ctx, (await newGuest(t)).auth, { method: 'apple_pay' });
    expect(apple.checkout.banners).toEqual(['TESTMILJØ – ingen rigtige penge', 'Simuleret']);
    expect(card.checkout.returnUrl).toBe(
      `${t.config.PUBLIC_WEB_URL}/lunch/return?purchaseId=${card.purchaseId}`,
    );
  });

  it('en gateway-timeout ved oprettelsen → 504, og betalingen er stadig pending', async () => {
    const { user, auth } = await newGuest(t);
    t.fake.nextBehaviour = { createDelayMs: 1000 };
    const res = await postPurchase(t, auth, {
      salesPointId: ctx.salesPointId,
      productId: ctx.lunchId,
      method: 'card',
    });
    expect(res.status).toBe(504);
    expect(res.body.code).toBe('GATEWAY_TIMEOUT');
    const { rows } = await t.db.query(`SELECT status FROM payments WHERE user_id = $1`, [user.id]);
    expect(rows).toEqual([{ status: 'pending' }]);
  });
});
