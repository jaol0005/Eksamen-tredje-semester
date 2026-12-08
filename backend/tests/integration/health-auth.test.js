// Health, Swagger UI, login og fælles 401/403 (FR-001, FR-030, C7, C8, C10).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTestContext, USERS, TEST_PASSWORD } from '../helpers.js';

const ctx = createTestContext();
beforeAll(() => ctx.reset());
afterAll(() => ctx.close());

describe('health og docs', () => {
  it('GET /api/health svarer ok med db', async () => {
    const res = await ctx.api().get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'ok' });
  });

  it('Swagger UI er tilgængelig på /api/docs', async () => {
    const res = await ctx.api().get('/api/docs/').redirects(1);
    expect(res.status).toBe(200);
    expect(res.text).toContain('swagger-ui');
  });

  it('ukendt adresse giver 404 i fælles fejlformat', async () => {
    const res = await ctx.api().get('/api/findes-ikke');
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ code: 'NOT_FOUND', message: expect.any(String) });
  });
});

describe('login og profil', () => {
  it('registrering giver en ekstern gæst med standard-HUB', async () => {
    const hubId = ctx.data.hubIds.HUB2;
    const res = await ctx
      .api()
      .post('/api/auth/register')
      .send({ email: 'ny@example.com', password: 'hemmelig123', name: 'Ny Gæst', defaultHubId: hubId });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      role: 'guest',
      confirmedGuestType: 'external',
      declaredGuestType: 'external',
      defaultHubId: hubId,
    });
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('registrering med samme mail giver 409', async () => {
    const res = await ctx
      .api()
      .post('/api/auth/register')
      .send({ email: USERS.external, password: 'hemmelig123', name: 'X', defaultHubId: ctx.data.hubIds.HUB1 });
    expect(res.status).toBe(409);
  });

  it('registrering kan ikke sætte rolle eller gæstetype', async () => {
    const res = await ctx
      .api()
      .post('/api/auth/register')
      .send({ email: 'x2@example.com', password: 'hemmelig123', name: 'X', defaultHubId: ctx.data.hubIds.HUB1, role: 'admin' });
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe('role');
  });

  it('login med rigtig og forkert adgangskode', async () => {
    const ok = await ctx.api().post('/api/auth/login').send({ email: USERS.admin, password: TEST_PASSWORD });
    expect(ok.status).toBe(200);
    expect(ok.body.user.role).toBe('admin');
    const bad = await ctx.api().post('/api/auth/login').send({ email: USERS.admin, password: 'forkert-kode' });
    expect(bad.status).toBe(401);
  });

  it('GET /api/me kræver login (401) og et gyldigt token', async () => {
    expect((await ctx.api().get('/api/me')).status).toBe(401);
    expect((await ctx.api().get('/api/me').set('Authorization', 'Bearer ugyldig')).status).toBe(401);
    const me = await ctx.as(USERS.external).get('/api/me');
    expect(me.status).toBe(200);
    expect(me.body.email).toBe(USERS.external);
  });

  it('GET /api/hubs viser HUB1–3 med fem salgssteder', async () => {
    const res = await ctx.api().get('/api/hubs');
    expect(res.body.map((h) => h.code)).toEqual(['HUB1', 'HUB2', 'HUB3']);
    expect(res.body.flatMap((h) => h.outlets)).toHaveLength(5);
    expect(res.body[0].outlets.map((o) => o.name).sort()).toEqual(['Kantinen', 'Kayīs', 'Madboderne']);
  });

  it('GET /api/outlets?hubId= filtrerer og kræver login', async () => {
    expect((await ctx.api().get('/api/outlets')).status).toBe(401);
    const res = await ctx.as(USERS.external).get(`/api/outlets?hubId=${ctx.data.hubIds.HUB1}`);
    expect(res.body).toHaveLength(3);
  });

  it('admin-endpoints: 401 uden login, 403 for gæst og personale', async () => {
    expect((await ctx.api().get('/api/admin/products')).status).toBe(401);
    expect((await ctx.as(USERS.external).get('/api/admin/products')).status).toBe(403);
    expect((await ctx.as(USERS.staff1).get('/api/admin/products')).status).toBe(403);
    expect((await ctx.as(USERS.admin).get('/api/admin/products')).status).toBe(200);
  });

  it('webhook uden korrekt Authorization giver 401', async () => {
    expect((await ctx.api().post('/api/payments/webhooks/nets').send({})).status).toBe(401);
    expect((await ctx.api().post('/api/payments/webhooks/nets').set('Authorization', 'test-webhook-auth').send({})).status).toBe(200);
  });
});
