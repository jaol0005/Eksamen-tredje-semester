// Fase 2 T045: Udsolgt pr. ret, salgssted og dag (FR-007, FR-024, US3 scenarie 6).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  MONDAY,
  countRows,
  createPaidOrder,
  defaultOrder,
  newGuest,
  postOrder,
  setupTakeawayTest,
} from '../helpers/takeaway.js';

let ctx;
let t;
let staff;

beforeAll(async () => {
  ctx = await setupTakeawayTest();
  t = ctx.t;
  staff = await newGuest(t, { role: 'staff' });
});

afterAll(async () => {
  await t?.close();
});

const soldOut = (method, productId, salesPointId = ctx.kantine.HUB1, query = '') => {
  const url = `/api/staff/takeaway/sales-points/${salesPointId}/sold-out/${productId}${query}`;
  return request(t.app)[method](url).set(staff.auth);
};

describe('udsolgt', () => {
  it('PUT → 204 og idempotent; menuen viser available = false; en ny bestilling → 422 og ingen betaling', async () => {
    const guest = await newGuest(t);
    const paid = await createPaidOrder(ctx, guest.auth, {
      lines: [{ productId: ctx.products.Globetrotter, quantity: 2 }],
    });

    expect((await soldOut('put', ctx.products.Globetrotter)).status).toBe(204);
    expect((await soldOut('put', ctx.products.Globetrotter)).status).toBe(204);
    expect(await countRows(t.db, 'takeaway_sold_out')).toBe(1);

    const other = await newGuest(t);
    const menu = await request(t.app)
      .get(`/api/takeaway/menu?salesPointId=${ctx.kantine.HUB1}&pickupDate=${MONDAY}`)
      .set(other.auth);
    expect(menu.body.items.find((i) => i.name === 'Globetrotter')).toMatchObject({
      available: false,
      unavailableReason: 'sold_out',
    });
    const res = await postOrder(
      t,
      other.auth,
      defaultOrder(ctx, { lines: [{ productId: ctx.products.Globetrotter, quantity: 1 }] }),
    );
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('ITEM_UNAVAILABLE');
    expect(await countRows(t.db, 'payments', 'user_id = $1', [other.user.id])).toBe(0);

    // Den betalte bestilling er uændret og står i oversigten og produktionslisten.
    const overview = await request(t.app)
      .get(`/api/staff/takeaway/overview?hubId=${ctx.hubIds.HUB1}`)
      .set(staff.auth);
    expect(overview.body.soldOut).toEqual([
      expect.objectContaining({
        productId: ctx.products.Globetrotter,
        productName: 'Globetrotter',
      }),
    ]);
    expect(overview.body.production.total).toEqual([
      expect.objectContaining({ productName: 'Globetrotter', quantity: 2 }),
    ]);
    expect(overview.body.slots[0].orders[0].orderId).toBe(paid.started.orderId);

    expect((await soldOut('delete', ctx.products.Globetrotter)).status).toBe(204);
    expect((await soldOut('delete', ctx.products.Globetrotter)).status).toBe(204);
    expect(
      (
        await postOrder(
          t,
          other.auth,
          defaultOrder(ctx, { lines: [{ productId: ctx.products.Globetrotter, quantity: 1 }] }),
        )
      ).status,
    ).toBe(201);
  });

  it('en anden dag påvirker ikke i dag', async () => {
    await soldOut('put', ctx.products.Sprout, ctx.kantine.HUB1, '?date=2026-12-08');
    const { auth } = await newGuest(t);
    const menu = await request(t.app)
      .get(`/api/takeaway/menu?salesPointId=${ctx.kantine.HUB1}&pickupDate=${MONDAY}`)
      .set(auth);
    expect(menu.body.items.find((i) => i.name === 'Sprout').available).toBe(true);
  });

  it('en ret, salgsstedet ikke udleverer → 404; en ugyldig dato → 400', async () => {
    expect((await soldOut('put', ctx.products['Dagens varme ret HUB2'])).status).toBe(404);
    expect(
      (await soldOut('put', ctx.products.Sprout, ctx.kantine.HUB1, '?date=i-dag')).status,
    ).toBe(400);
  });
});
