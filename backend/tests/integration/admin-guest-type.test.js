// T078: Admin bekræfter eller fjerner intern gæstetype (FR-005, FR-027, US4 scenarie 2, C11).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contractErrors } from '../helpers/contract.js';
import { buyLunch, newGuest, setupLunchTest } from '../helpers/lunch.js';

let ctx;
let t;
let admin;

beforeAll(async () => {
  ctx = await setupLunchTest();
  t = ctx.t;
  admin = (await newGuest(t, { role: 'admin' })).auth;
});

afterAll(async () => {
  await t?.close();
});

const setGuestType = (auth, userId, confirmedGuestType) =>
  request(t.app)
    .put(`/api/admin/users/${userId}/guest-type`)
    .set(auth)
    .send({ confirmedGuestType });

async function settle(auth, started) {
  t.fake.setScenario(started.paymentId, 'charged');
  await request(t.app).post(`/api/lunch/purchases/${started.purchaseId}/verify`).set(auth);
}

describe('GET /api/admin/users', () => {
  it('unconfirmedInternal=true viser gæster, der har angivet intern uden bekræftelse', async () => {
    const waiting = await newGuest(t, {
      declaredGuestType: 'internal',
      name: 'Venter Vestergaard',
    });
    const confirmed = await newGuest(t, { guestType: 'internal', confirmedBy: 'admin' });
    const external = await newGuest(t);

    const res = await request(t.app).get('/api/admin/users?unconfirmedInternal=true').set(admin);
    expect(res.status).toBe(200);
    expect(contractErrors(res, 'GET', '/admin/users')).toEqual([]);
    const ids = res.body.map((u) => u.id);
    expect(ids).toContain(waiting.user.id);
    expect(ids).not.toContain(confirmed.user.id);
    expect(ids).not.toContain(external.user.id);
    expect(res.body.every((u) => u.role === 'guest')).toBe(true);
  });

  it('q søger i navn og mail', async () => {
    const { user } = await newGuest(t, { name: 'Findes Frandsen' });
    const res = await request(t.app)
      .get(`/api/admin/users?q=${encodeURIComponent('findes')}`)
      .set(admin);
    expect(res.body.map((u) => u.id)).toEqual([user.id]);
  });

  it('en ugyldig parameter → 400', async () => {
    const res = await request(t.app).get('/api/admin/users?unconfirmedInternal=måske').set(admin);
    expect(res.status).toBe(400);
  });
});

describe('PUT /api/admin/users/{id}/guest-type', () => {
  it('intern → næste køb koster 3095 og guest_type_confirmed_by = admin; ekstern → 6190', async () => {
    const guest = await newGuest(t, { declaredGuestType: 'internal' });
    const first = await buyLunch(ctx, guest.auth);
    expect(first.amountOre).toBe(6190);
    await settle(guest.auth, first);

    const res = await setGuestType(admin, guest.user.id, 'internal');
    expect(res.status).toBe(200);
    expect(contractErrors(res, 'PUT', '/admin/users/{userId}/guest-type')).toEqual([]);
    expect(res.body).toMatchObject({
      confirmedGuestType: 'internal',
      guestTypeConfirmedBy: 'admin',
    });
    const { rows } = await t.db.query(
      `SELECT guest_type_confirmed_by, guest_type_confirmed_at FROM users WHERE id = $1`,
      [guest.user.id],
    );
    expect(rows[0].guest_type_confirmed_by).toBe('admin');
    expect(rows[0].guest_type_confirmed_at).not.toBeNull();

    const second = await buyLunch(ctx, guest.auth);
    expect(second.amountOre).toBe(3095);
    await settle(guest.auth, second);

    const removed = await setGuestType(admin, guest.user.id, 'external');
    expect(removed.body).toMatchObject({
      confirmedGuestType: 'external',
      guestTypeConfirmedBy: null,
    });
    expect((await buyLunch(ctx, guest.auth)).amountOre).toBe(6190);
  });

  it('admin kan overtage en bekræftelse fra arbejdsmailen', async () => {
    const guest = await newGuest(t, { guestType: 'internal', confirmedBy: 'work_email' });
    const res = await setGuestType(admin, guest.user.id, 'internal');
    expect(res.body.guestTypeConfirmedBy).toBe('admin');
  });

  it('kun gæster kan have en gæstetype; ukendt bruger → 404', async () => {
    const staff = await newGuest(t, { role: 'staff' });
    expect((await setGuestType(admin, staff.user.id, 'internal')).status).toBe(404);
    expect(
      (await setGuestType(admin, '00000000-0000-4000-8000-000000000000', 'internal')).status,
    ).toBe(404);
  });

  it('ugyldig værdi → 400', async () => {
    const guest = await newGuest(t);
    const res = await request(t.app)
      .put(`/api/admin/users/${guest.user.id}/guest-type`)
      .set(admin)
      .send({ confirmedGuestType: 'internal', guestTypeConfirmedBy: 'work_email' });
    expect(res.status).toBe(400);
  });

  it('en gæst → 403', async () => {
    const guest = await newGuest(t);
    expect((await setGuestType(guest.auth, guest.user.id, 'internal')).status).toBe(403);
  });
});
