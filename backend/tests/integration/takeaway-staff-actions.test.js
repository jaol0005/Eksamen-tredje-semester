// Fase 2 T043: Klar, Udleveret og Fortryd (FR-017, FR-022, SC-010, R6).
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_NOW,
  createOrder,
  createPaidOrder,
  newGuest,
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

beforeEach(() => t.clock.set(DEFAULT_NOW));

afterAll(async () => {
  await t?.close();
});

const act = (orderId, action) =>
  request(t.app).post(`/api/staff/takeaway/orders/${orderId}/${action}`).set(staff.auth);

async function paidOrder() {
  const guest = await newGuest(t);
  const { started } = await createPaidOrder(ctx, guest.auth);
  return { guest, id: started.orderId };
}

const changes = async (orderId) =>
  (
    await t.db.query(
      `SELECT from_status, to_status, actor, actor_user_id, undone_at IS NOT NULL AS undone
         FROM takeaway_status_changes WHERE order_id = $1 ORDER BY changed_at, to_status`,
      [orderId],
    )
  ).rows;

describe('Klar', () => {
  it('paid → ready; ready igen → 200 uden ny hændelse; ready på collected → 409 INVALID_STATUS_CHANGE', async () => {
    const { id } = await paidOrder();
    const res = await act(id, 'ready');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'ready',
      statusLabel: 'Klar til afhentning',
      canUndo: true,
    });
    expect(res.body.readyAt).toBeTruthy();
    expect((await act(id, 'ready')).status).toBe(200);
    expect((await changes(id)).filter((c) => c.to_status === 'ready')).toHaveLength(1);
    await act(id, 'collect');
    const again = await act(id, 'ready');
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('INVALID_STATUS_CHANGE');
  });
});

describe('Udleveret', () => {
  it('collect fra paid og fra ready → collected med collectedAt; igen → 409 ALREADY_COLLECTED', async () => {
    const a = await paidOrder();
    const fromPaid = await act(a.id, 'collect');
    expect(fromPaid.body).toMatchObject({ status: 'collected', statusLabel: 'Udleveret' });
    expect(fromPaid.body.collectedAt).toBeTruthy();
    const again = await act(a.id, 'collect');
    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({
      code: 'ALREADY_COLLECTED',
      message: expect.stringMatching(/Allerede udleveret/),
    });

    const b = await paidOrder();
    await act(b.id, 'ready');
    expect((await act(b.id, 'collect')).body.status).toBe('collected');
  });

  it('to samtidige collect → én 200 og én 409; én aktiv hændelse → collected', async () => {
    const { id } = await paidOrder();
    const results = await Promise.all([act(id, 'collect'), act(id, 'collect')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      (await changes(id)).filter((c) => c.to_status === 'collected' && !c.undone),
    ).toHaveLength(1);
  });

  it('gæsten ser den nye status, og hændelserne har actor_user_id', async () => {
    const { guest, id } = await paidOrder();
    await act(id, 'collect');
    const res = await request(t.app).get(`/api/takeaway/orders/${id}`).set(guest.auth);
    expect(res.body).toMatchObject({ status: 'collected', statusLabel: 'Udleveret' });
    expect(res.body.collectedAt).toBeTruthy();
    const staffChange = (await changes(id)).find((c) => c.to_status === 'collected');
    expect(staffChange).toMatchObject({ actor: 'staff', actor_user_id: staff.user.id });
  });
});

describe('Fortryd', () => {
  it('undo efter collect → tidligere status uden collectedAt; igen efter ready → paid; derefter 409 NOTHING_TO_UNDO', async () => {
    const { id } = await paidOrder();
    await act(id, 'ready');
    await act(id, 'collect');
    const first = await act(id, 'undo');
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ status: 'ready', collectedAt: null });
    const second = await act(id, 'undo');
    expect(second.body).toMatchObject({ status: 'paid', canUndo: false });
    const third = await act(id, 'undo');
    expect(third.status).toBe(409);
    expect(third.body.code).toBe('NOTHING_TO_UNDO');
    // Systemets NULL → paid er ikke fortrudt.
    expect((await changes(id)).find((c) => c.to_status === 'paid')).toMatchObject({
      actor: 'system',
      undone: false,
    });
  });

  it('undo fra paid → collect direkte → paid', async () => {
    const { id } = await paidOrder();
    await act(id, 'collect');
    expect((await act(id, 'undo')).body.status).toBe('paid');
  });

  it('undo dagen efter → 409 PICKUP_DAY_OVER', async () => {
    const { id } = await paidOrder();
    await act(id, 'collect');
    t.clock.set(new Date(DEFAULT_NOW.getTime() + 24 * 3600_000));
    const res = await act(id, 'undo');
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PICKUP_DAY_OVER');
  });
});

describe('ikke betalte og ukendte bestillinger', () => {
  it('→ 404 på ready, collect og undo', async () => {
    const guest = await newGuest(t);
    const pending = await createOrder(ctx, guest.auth);
    for (const action of ['ready', 'collect', 'undo']) {
      expect((await act(pending.orderId, action)).status).toBe(404);
      expect((await act('00000000-0000-4000-8000-000000000000', action)).status).toBe(404);
    }
  });
});
