// T069: Profil og standard-HUB (FR-002, FR-005, FR-007, US3 scenarie 1 og 8, C11).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contractErrors } from '../helpers/contract.js';
import { newGuest, setupLunchTest } from '../helpers/lunch.js';

let ctx;
let t;

beforeAll(async () => {
  ctx = await setupLunchTest();
  t = ctx.t;
});

afterAll(async () => {
  await t?.close();
});

const patchMe = (auth, body) => request(t.app).patch('/api/me').set(auth).send(body);

describe('POST /api/auth/register', () => {
  it('en ny bruger er ekstern med role = guest', async () => {
    const res = await request(t.app).post('/api/auth/register').send({
      name: 'Ny Gæst',
      email: 'ny-gaest@test.dk',
      password: 'en-god-adgangskode',
      defaultHubId: ctx.hubIds.HUB1,
    });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      role: 'guest',
      declaredGuestType: 'external',
      confirmedGuestType: 'external',
      guestTypeConfirmedBy: null,
    });
  });
});

describe('PATCH /api/me', () => {
  it('ændrer navn, defaultHubId og declaredGuestType', async () => {
    const { auth } = await newGuest(t);
    const res = await patchMe(auth, {
      name: 'Nyt Navn',
      defaultHubId: ctx.hubIds.HUB2,
      declaredGuestType: 'internal',
    });
    expect(res.status).toBe(200);
    expect(contractErrors(res, 'PATCH', '/me')).toEqual([]);
    expect(res.body).toMatchObject({
      name: 'Nyt Navn',
      defaultHubId: ctx.hubIds.HUB2,
      declaredGuestType: 'internal',
      // Angivet intern giver ikke den interne pris (FR-005).
      confirmedGuestType: 'external',
    });
    const me = await request(t.app).get('/api/me').set(auth);
    expect(me.body.name).toBe('Nyt Navn');
  });

  it.each([
    [{ confirmedGuestType: 'internal' }],
    [{ role: 'admin' }],
    [{ name: 'X', guestTypeConfirmedBy: 'admin' }],
    [{}],
    [{ name: '' }],
    [{ defaultHubId: 'ikke-et-uuid' }],
  ])('%j → 400 og intet ændres', async (body) => {
    const { auth, user } = await newGuest(t);
    const res = await patchMe(auth, body);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    const { rows } = await t.db.query(
      `SELECT role, confirmed_guest_type, name FROM users WHERE id = $1`,
      [user.id],
    );
    expect(rows[0]).toMatchObject({ role: 'guest', confirmed_guest_type: 'external' });
    expect(rows[0].name).toBe(user.name);
  });

  it('en ukendt eller lukket HUB → 400', async () => {
    const { auth } = await newGuest(t);
    const res = await patchMe(auth, { defaultHubId: '00000000-0000-4000-8000-000000000000' });
    expect(res.status).toBe(400);
  });

  it('en ny standard-HUB ændrer salgsstederne i menuen', async () => {
    const { auth } = await newGuest(t);
    const before = await request(t.app).get('/api/lunch/menu').set(auth);
    expect(before.body.hub.code).toBe('HUB1');
    expect(before.body.salesPoints).toHaveLength(3);

    await patchMe(auth, { defaultHubId: ctx.hubIds.HUB3 });
    const after = await request(t.app).get('/api/lunch/menu').set(auth);
    expect(after.body.hub.code).toBe('HUB3');
    expect(after.body.salesPoints.map((s) => s.salesPoint.name)).toEqual(['Kantinen']);
  });

  it('uden token → 401', async () => {
    expect((await request(t.app).patch('/api/me').send({ name: 'X' })).status).toBe(401);
  });
});
