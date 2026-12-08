// T045 (fase 1): gæstetype – angivet, mailbekræftet og admin-bekræftet (FR-003, FR-004, C7).
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { query } from '../../src/db/index.js';

const ctx = createTestContext();
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

const me = async (email) => (await ctx.as(email).get('/api/me')).body;
const tokenFromMail = () => /token=([A-Za-z0-9_-]+)/.exec(ctx.mailSender.last().text)[1];

describe('gæstetype', () => {
  it('ny gæst er ekstern', async () => {
    const res = await ctx
      .api()
      .post('/api/auth/register')
      .send({ email: 'ny@madkastellet.test', password: 'hemmelig123', name: 'Ny Gæst', defaultHubId: ctx.data.hubIds.HUB1 });
    expect(res.body.user).toMatchObject({ declaredGuestType: 'external', confirmedGuestType: 'external', guestTypeConfirmedBy: null });
  });

  it('angivet intern uden bekræftelse er stadig ekstern', async () => {
    const res = await ctx.as(USERS.external).patch('/api/me').send({ declaredGuestType: 'internal' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ declaredGuestType: 'internal', confirmedGuestType: 'external' });
  });

  it('confirmedGuestType kan ikke sættes via PATCH /api/me (400)', async () => {
    const res = await ctx.as(USERS.external).patch('/api/me').send({ confirmedGuestType: 'internal' });
    expect(res.status).toBe(400);
    expect((await me(USERS.external)).confirmedGuestType).toBe('external');
  });

  it('mail uden lejerdomæne giver 422 og ingen mail', async () => {
    const res = await ctx.as(USERS.external).post('/api/me/guest-type/email-verification').send({ email: 'eva@gmail.com' });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('NOT_A_LESSEE_DOMAIN');
    expect(ctx.mailSender.sent).toHaveLength(0);
  });

  it('gyldigt link gør gæsten intern (bekræftet med mail); tokenet gemmes kun som hash', async () => {
    const req = await ctx.as(USERS.external).post('/api/me/guest-type/email-verification').send({ email: 'eva@klp.test' });
    expect(req.status).toBe(202);
    expect(ctx.mailSender.last().to).toBe('eva@klp.test');
    const token = tokenFromMail();
    const stored = await query(`SELECT token_hash FROM email_verifications`);
    expect(stored.rows[0].token_hash).not.toBe(token);
    expect(JSON.stringify(stored.rows)).not.toContain(token);

    const res = await ctx.as(USERS.external).post('/api/me/guest-type/email-verification/confirm').send({ token });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ confirmedGuestType: 'internal', guestTypeConfirmedBy: 'email' });
  });

  it('brugt link giver 410', async () => {
    await ctx.as(USERS.external).post('/api/me/guest-type/email-verification').send({ email: 'eva@klp.test' });
    const token = tokenFromMail();
    await ctx.as(USERS.external).post('/api/me/guest-type/email-verification/confirm').send({ token });
    const again = await ctx.as(USERS.external).post('/api/me/guest-type/email-verification/confirm').send({ token });
    expect(again.status).toBe(410);
  });

  it('udløbet link giver 410, og gæsten forbliver ekstern', async () => {
    await ctx.as(USERS.external).post('/api/me/guest-type/email-verification').send({ email: 'eva@klp.test' });
    const token = tokenFromMail();
    await query(`UPDATE email_verifications SET expires_at = now() - interval '1 minute'`);
    const res = await ctx.as(USERS.external).post('/api/me/guest-type/email-verification/confirm').send({ token });
    expect(res.status).toBe(410);
    expect(res.body.code).toBe('LINK_EXPIRED');
    expect((await me(USERS.external)).confirmedGuestType).toBe('external');
  });

  it('en anden brugers link kan ikke bruges (410)', async () => {
    await ctx.as(USERS.external).post('/api/me/guest-type/email-verification').send({ email: 'eva@klp.test' });
    const res = await ctx.as(USERS.declared).post('/api/me/guest-type/email-verification/confirm').send({ token: tokenFromMail() });
    expect(res.status).toBe(410);
  });
});
