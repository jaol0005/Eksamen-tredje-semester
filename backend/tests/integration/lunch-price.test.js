// T071: Prisen findes på serveren ud fra den bekræftede gæstetype og låses ved oprettelsen
// (FR-005–FR-008, SC-004, C5, C11).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buyLunch, newGuest, postPurchase, setupLunchTest } from '../helpers/lunch.js';

let ctx;
let t;

beforeAll(async () => {
  ctx = await setupLunchTest();
  t = ctx.t;
});

afterAll(async () => {
  await t?.close();
});

async function paymentRow(paymentId) {
  const { rows } = await t.db.query(
    `SELECT amount_ore, guest_type, status FROM payments WHERE id = $1`,
    [paymentId],
  );
  return rows[0];
}

describe('pris efter bekræftet gæstetype', () => {
  it.each([
    ['ekstern', {}, 6190],
    [
      'intern bekræftet via arbejdsmail',
      { guestType: 'internal', confirmedBy: 'work_email' },
      3095,
    ],
    ['intern bekræftet af admin', { guestType: 'internal', confirmedBy: 'admin' }, 3095],
    ['angivet intern uden bekræftelse', { declaredGuestType: 'internal' }, 6190],
  ])('%s → %s øre i menuen og på betalingen', async (_label, options, expected) => {
    const { auth } = await newGuest(t, options);
    const menu = await request(t.app).get('/api/lunch/menu').set(auth);
    expect(menu.body.salesPoints[0].items[0].priceOre).toBe(expected);

    const started = await buyLunch(ctx, auth);
    expect(started.amountOre).toBe(expected);
    const payment = await paymentRow(started.paymentId);
    expect(payment.amount_ore).toBe(expected);
    expect(payment.guest_type).toBe(options.guestType === 'internal' ? 'internal' : 'external');
  });

  it('en pris eller gæstetype i købet giver 400 og ingen betaling', async () => {
    const { auth, user } = await newGuest(t);
    for (const extra of [{ amountOre: 1 }, { guestType: 'internal' }, { price: 1 }]) {
      const res = await postPurchase(t, auth, {
        salesPointId: ctx.salesPointId,
        productId: ctx.lunchId,
        method: 'card',
        ...extra,
      });
      expect(res.status).toBe(400);
    }
    const { rows } = await t.db.query(
      `SELECT count(*)::int AS n FROM payments WHERE user_id = $1`,
      [user.id],
    );
    expect(rows[0].n).toBe(0);
  });
});

describe('låst beløb og gæstetype', () => {
  it('bliver gæstetypen bekræftet, mens betalingen afventer, beholder betalingen gæstetype og beløb', async () => {
    const { auth, user } = await newGuest(t, { declaredGuestType: 'internal' });
    const started = await buyLunch(ctx, auth);

    await t.db.query(
      `UPDATE users SET confirmed_guest_type = 'internal', guest_type_confirmed_by = 'admin',
              guest_type_confirmed_at = now() WHERE id = $1`,
      [user.id],
    );
    t.fake.setScenario(started.paymentId, 'charged');
    const verified = await request(t.app)
      .post(`/api/lunch/purchases/${started.purchaseId}/verify`)
      .set(auth);
    expect(verified.body).toMatchObject({
      status: 'confirmed',
      amountOre: 6190,
      guestType: 'external',
    });
    expect(await paymentRow(started.paymentId)).toMatchObject({
      amount_ore: 6190,
      guest_type: 'external',
    });

    // Næste køb bruger den nye gæstetype.
    const next = await buyLunch(ctx, auth);
    expect(next.amountOre).toBe(3095);
  });

  // Kører sidst i filen, fordi den ændrer prisen.
  it('en prisændring efter oprettelsen ændrer ikke payments.amount_ore', async () => {
    const { auth } = await newGuest(t);
    const started = await buyLunch(ctx, auth);

    await t.db.withTransaction(async (tx) => {
      await tx.query(
        `UPDATE prices SET valid_to = now()
          WHERE product_id = $1 AND guest_type = 'external' AND valid_to IS NULL`,
        [ctx.lunchId],
      );
      await tx.query(
        `INSERT INTO prices (product_id, guest_type, amount_ore, valid_from)
         VALUES ($1, 'external', 7000, now())`,
        [ctx.lunchId],
      );
    });

    t.fake.setScenario(started.paymentId, 'charged');
    await request(t.app).post(`/api/lunch/purchases/${started.purchaseId}/verify`).set(auth);
    expect(await paymentRow(started.paymentId)).toMatchObject({
      amount_ore: 6190,
      status: 'confirmed',
    });

    const other = await newGuest(t);
    expect((await buyLunch(ctx, other.auth)).amountOre).toBe(7000);
  });
});
