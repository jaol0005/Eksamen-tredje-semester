// T070: Arbejdsmail og intern gæstetype med mail i hukommelsen og falsk ur
// (FR-005, FR-005a, US3 scenarie 3–6, C7, C11).
import { createHash } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { contractErrors } from '../helpers/contract.js';
import { newGuest, setupLunchTest } from '../helpers/lunch.js';

const START = '2026-12-10T09:00:00Z';
const DAY_MS = 24 * 60 * 60 * 1000;

let ctx;
let t;

beforeAll(async () => {
  ctx = await setupLunchTest({ now: START });
  t = ctx.t;
});

afterAll(async () => {
  await t?.close();
});

beforeEach(() => {
  t.clock.set(START);
  t.mail.sent.length = 0;
});

const putWorkEmail = (auth, workEmail) =>
  request(t.app).put('/api/me/work-email').set(auth).send({ workEmail });
const verifyToken = (auth, token) =>
  request(t.app).post('/api/me/work-email/verify').set(auth).send({ token });
const me = async (auth) => (await request(t.app).get('/api/me').set(auth)).body;

/** Tokenet fra linket i den sidst sendte mail. */
function tokenFromMail() {
  const mail = t.mail.sent.at(-1);
  const match = /verify-email\?token=([A-Za-z0-9_-]+)/.exec(mail.text);
  if (!match) throw new Error(`Intet link i mailen: ${mail.text}`);
  return match[1];
}

let counter = 0;
const unique = (domain) => `medarbejder${++counter}@${domain}`;

describe('PUT /api/me/work-email', () => {
  it('sender én mail med et link, og databasen har kun SHA-256-hashen', async () => {
    const { auth, user } = await newGuest(t);
    const email = unique('nordlys.test');
    const res = await putWorkEmail(auth, email);
    expect(res.status).toBe(202);
    expect(contractErrors(res, 'PUT', '/me/work-email')).toEqual([]);
    expect(res.body).toMatchObject({ workEmail: email, workEmailVerified: false });

    expect(t.mail.sent).toHaveLength(1);
    expect(t.mail.sent[0].to).toBe(email);
    expect(t.mail.sent[0].text).toContain(`${t.config.PUBLIC_WEB_URL}/verify-email?token=`);

    const token = tokenFromMail();
    const { rows } = await t.db.query(
      `SELECT token_hash, expires_at, used_at FROM email_verifications WHERE user_id = $1`,
      [user.id],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).toBe(createHash('sha256').update(token).digest('hex'));
    expect(rows[0].token_hash).not.toContain(token);
    expect(rows[0].expires_at.getTime()).toBe(new Date(START).getTime() + DAY_MS);
    expect(rows[0].used_at).toBeNull();
  });

  it('kun gæster; ugyldig mail → 400', async () => {
    const staff = await newGuest(t, { role: 'staff' });
    expect((await putWorkEmail(staff.auth, unique('nordlys.test'))).status).toBe(403);
    const { auth } = await newGuest(t);
    expect((await putWorkEmail(auth, 'ikke-en-mail')).status).toBe(400);
    expect(t.mail.sent).toHaveLength(0);
  });
});

describe('POST /api/me/work-email/verify', () => {
  it('et lejerdomæne → intern med guest_type_confirmed_by = work_email', async () => {
    const { auth } = await newGuest(t);
    await putWorkEmail(auth, unique('nordlys.test'));
    const res = await verifyToken(auth, tokenFromMail());
    expect(res.status).toBe(200);
    expect(contractErrors(res, 'POST', '/me/work-email/verify')).toEqual([]);
    expect(res.body).toMatchObject({
      workEmailVerified: true,
      confirmedGuestType: 'internal',
      guestTypeConfirmedBy: 'work_email',
      declaredGuestType: 'internal',
    });
  });

  it('domænet sammenlignes uden forskel på store og små bogstaver', async () => {
    const { auth } = await newGuest(t);
    await putWorkEmail(auth, `Chef${++counter}@Havblik.TEST`);
    const res = await verifyToken(auth, tokenFromMail());
    expect(res.body).toMatchObject({ confirmedGuestType: 'internal' });
  });

  it('et domæne uden lejer → verificeret, men fortsat ekstern', async () => {
    const { auth } = await newGuest(t);
    await putWorkEmail(auth, unique('andet-firma.dk'));
    const res = await verifyToken(auth, tokenFromMail());
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      workEmailVerified: true,
      confirmedGuestType: 'external',
      guestTypeConfirmedBy: null,
    });
  });

  it('en deaktiveret lejer giver ikke intern', async () => {
    await t.db.query(
      `INSERT INTO tenants (name, active) VALUES ('Lukket ApS', false) RETURNING id`,
    );
    await t.db.query(
      `INSERT INTO tenant_email_domains (tenant_id, domain)
       SELECT id, 'lukket.test' FROM tenants WHERE name = 'Lukket ApS'`,
    );
    const { auth } = await newGuest(t);
    await putWorkEmail(auth, unique('lukket.test'));
    expect((await verifyToken(auth, tokenFromMail())).body.confirmedGuestType).toBe('external');
  });

  it('et brugt link → 410 LINK_EXPIRED', async () => {
    const { auth } = await newGuest(t);
    await putWorkEmail(auth, unique('nordlys.test'));
    const token = tokenFromMail();
    expect((await verifyToken(auth, token)).status).toBe(200);
    const again = await verifyToken(auth, token);
    expect(again.status).toBe(410);
    expect(contractErrors(again, 'POST', '/me/work-email/verify')).toEqual([]);
    expect(again.body.code).toBe('LINK_EXPIRED');
  });

  it('et link efter 24 timer → 410, og gæsten er fortsat ekstern', async () => {
    const { auth } = await newGuest(t);
    await putWorkEmail(auth, unique('nordlys.test'));
    const token = tokenFromMail();
    t.clock.set(new Date(new Date(START).getTime() + DAY_MS + 1000));
    const res = await verifyToken(auth, token);
    expect(res.status).toBe(410);
    expect((await me(auth)).confirmedGuestType).toBe('external');
  });

  it('et link lige før 24 timer virker', async () => {
    const { auth } = await newGuest(t);
    await putWorkEmail(auth, unique('nordlys.test'));
    const token = tokenFromMail();
    t.clock.set(new Date(new Date(START).getTime() + DAY_MS - 1000));
    expect((await verifyToken(auth, token)).status).toBe(200);
  });

  it('et ukendt token eller en anden gæsts link → 410', async () => {
    const a = await newGuest(t);
    const b = await newGuest(t);
    await putWorkEmail(a.auth, unique('nordlys.test'));
    const token = tokenFromMail();
    expect((await verifyToken(b.auth, token)).status).toBe(410);
    expect((await verifyToken(a.auth, 'x'.repeat(43))).status).toBe(410);
    expect((await me(b.auth)).confirmedGuestType).toBe('external');
  });

  it('et link til en tidligere arbejdsmail virker ikke, når mailen er skiftet', async () => {
    const { auth } = await newGuest(t);
    await putWorkEmail(auth, unique('nordlys.test'));
    const oldToken = tokenFromMail();
    await putWorkEmail(auth, unique('andet-firma.dk'));
    expect((await verifyToken(auth, oldToken)).status).toBe(410);
    expect((await me(auth)).confirmedGuestType).toBe('external');
  });

  it('samme arbejdsmail verificeret på en anden konto → 409 WORK_EMAIL_TAKEN, og kontoen forbliver ekstern', async () => {
    const email = unique('nordlys.test');
    const a = await newGuest(t);
    const b = await newGuest(t);
    await putWorkEmail(a.auth, email);
    const tokenA = tokenFromMail();
    await putWorkEmail(b.auth, email);
    const tokenB = tokenFromMail();

    expect((await verifyToken(a.auth, tokenA)).status).toBe(200);
    const res = await verifyToken(b.auth, tokenB);
    expect(res.status).toBe(409);
    expect(contractErrors(res, 'POST', '/me/work-email/verify')).toEqual([]);
    expect(res.body.code).toBe('WORK_EMAIL_TAKEN');
    expect(await me(b.auth)).toMatchObject({
      confirmedGuestType: 'external',
      workEmailVerified: false,
    });

    // Når mailen allerede er verificeret et andet sted, afvises den straks.
    const c = await newGuest(t);
    const put = await putWorkEmail(c.auth, email.toUpperCase());
    expect(put.status).toBe(409);
    expect(put.body.code).toBe('WORK_EMAIL_TAKEN');
  });

  it('kræver login', async () => {
    const res = await request(t.app)
      .post('/api/me/work-email/verify')
      .send({ token: 'x'.repeat(43) });
    expect(res.status).toBe(401);
  });
});

describe('ny arbejdsmail og DELETE', () => {
  async function verifiedInternal() {
    const guest = await newGuest(t);
    await putWorkEmail(guest.auth, unique('nordlys.test'));
    await verifyToken(guest.auth, tokenFromMail());
    return guest;
  }

  it('en ny arbejdsmail fjerner den automatiske bekræftelse', async () => {
    const { auth } = await verifiedInternal();
    const res = await putWorkEmail(auth, unique('havblik.test'));
    expect(res.body).toMatchObject({
      confirmedGuestType: 'external',
      guestTypeConfirmedBy: null,
      workEmailVerified: false,
    });
  });

  it('DELETE fjerner arbejdsmailen og den automatiske bekræftelse', async () => {
    const { auth } = await verifiedInternal();
    const res = await request(t.app).delete('/api/me/work-email').set(auth);
    expect(res.status).toBe(200);
    expect(contractErrors(res, 'DELETE', '/me/work-email')).toEqual([]);
    expect(res.body).toMatchObject({
      workEmail: null,
      workEmailVerified: false,
      confirmedGuestType: 'external',
      guestTypeConfirmedBy: null,
    });
  });

  it('admins bekræftelse bliver stående ved ny arbejdsmail og DELETE', async () => {
    const { auth } = await newGuest(t, { guestType: 'internal', confirmedBy: 'admin' });
    await putWorkEmail(auth, unique('andet-firma.dk'));
    expect(await me(auth)).toMatchObject({
      confirmedGuestType: 'internal',
      guestTypeConfirmedBy: 'admin',
    });
    await verifyToken(auth, tokenFromMail());
    await request(t.app).delete('/api/me/work-email').set(auth);
    expect(await me(auth)).toMatchObject({
      confirmedGuestType: 'internal',
      guestTypeConfirmedBy: 'admin',
      workEmail: null,
    });
  });
});

describe('logning', () => {
  it('tokenet står ikke i loggen', async () => {
    t.logs.clear();
    const { auth } = await newGuest(t);
    await putWorkEmail(auth, unique('nordlys.test'));
    const token = tokenFromMail();
    await verifyToken(auth, token);
    await verifyToken(auth, token);
    expect(t.logs.text()).not.toContain(token);
  });
});
