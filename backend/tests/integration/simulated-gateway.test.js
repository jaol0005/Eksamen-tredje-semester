// T040: Simuleret MobilePay og Apple Pay (FR-017, FR-017a, C2, C7, C11).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buyLunch, newGuest, setupLunchTest } from '../helpers/lunch.js';

const PHONE = '12345678';

let ctx;
let t;

beforeAll(async () => {
  ctx = await setupLunchTest();
  t = ctx.t;
});

afterAll(async () => {
  await t?.close();
});

const sim = (id, suffix = '') => `/api/payments/simulated/${id}${suffix}`;

async function start(method) {
  const guest = await newGuest(t);
  const started = await buyLunch(ctx, guest.auth, { method });
  return { ...guest, started, simId: started.checkout.simulatedPaymentId };
}

const verify = (auth, purchaseId) =>
  request(t.app).post(`/api/lunch/purchases/${purchaseId}/verify`).set(auth);

describe('GET /api/payments/simulated/{id}', () => {
  it('giver data til den simulerede skærm med label, bannere, købets id og retur-side', async () => {
    const { auth, started, simId } = await start('apple_pay');
    const res = await request(t.app).get(sim(simId)).set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      simulatedPaymentId: simId,
      purchaseId: started.purchaseId,
      method: 'apple_pay',
      amountOre: 6190,
      status: 'created',
      label: 'Apple Pay (simuleret) – Testbetaling',
      banners: ['TESTMILJØ – ingen rigtige penge', 'Simuleret'],
      returnUrl: `${t.config.PUBLIC_WEB_URL}/lunch/return?purchaseId=${started.purchaseId}`,
    });
  });

  it('en anden gæsts simulerede betaling → 404', async () => {
    const { simId } = await start('mobilepay');
    const other = await newGuest(t);
    expect((await request(t.app).get(sim(simId)).set(other.auth)).status).toBe(404);
    expect(
      (
        await request(t.app)
          .post(sim(simId, '/authorize'))
          .set(other.auth)
          .send({ phoneNumber: PHONE, swipeConfirmed: true })
      ).status,
    ).toBe(404);
    expect((await request(t.app).post(sim(simId, '/decline')).set(other.auth)).status).toBe(404);
  });
});

describe('Apple Pay (simuleret)', () => {
  it.each([[{}], [{ confirmation: 'single_tap' }], [{ confirmation: 'double_tap', extra: 1 }]])(
    'uden gyldig confirmation → 400 (%j)',
    async (body) => {
      const { auth, simId } = await start('apple_pay');
      const res = await request(t.app).post(sim(simId, '/authorize')).set(auth).send(body);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    },
  );

  it.each(['double_tap', 'biometric'])(
    '%s godkender, men først verify giver confirmed',
    async (confirmation) => {
      const { auth, started, simId } = await start('apple_pay');
      const res = await request(t.app)
        .post(sim(simId, '/authorize'))
        .set(auth)
        .send({ confirmation });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('authorized');

      // authorize alene bekræfter ikke betalingen (C2)
      const before = await request(t.app)
        .get(`/api/lunch/purchases/${started.purchaseId}`)
        .set(auth);
      expect(before.body.status).toBe('pending');

      const after = await verify(auth, started.purchaseId);
      expect(after.body).toMatchObject({ status: 'confirmed', channel: 'simulated' });
      const { rows } = await t.db.query(
        `SELECT status FROM simulated_gateway_payments WHERE id = $1`,
        [simId],
      );
      expect(rows[0].status).toBe('charged');
    },
  );

  it('MobilePay-felter til en Apple Pay-betaling → 400', async () => {
    const { auth, simId } = await start('apple_pay');
    const res = await request(t.app)
      .post(sim(simId, '/authorize'))
      .set(auth)
      .send({ phoneNumber: PHONE, swipeConfirmed: true });
    expect(res.status).toBe(400);
  });
});

describe('MobilePay (simuleret)', () => {
  it.each([
    [{ phoneNumber: PHONE }],
    [{ phoneNumber: PHONE, swipeConfirmed: false }],
    [{ phoneNumber: '1234567', swipeConfirmed: true }],
    [{ phoneNumber: '1234567a', swipeConfirmed: true }],
    [{ swipeConfirmed: true }],
  ])('uden swipe eller med et ugyldigt nummer → 400 (%j)', async (body) => {
    const { auth, simId } = await start('mobilepay');
    const res = await request(t.app).post(sim(simId, '/authorize')).set(auth).send(body);
    expect(res.status).toBe(400);
  });

  it('nummer + swipe godkender; verify giver confirmed med kanalen simulated', async () => {
    const { auth, started, simId } = await start('mobilepay');
    const res = await request(t.app)
      .post(sim(simId, '/authorize'))
      .set(auth)
      .send({ phoneNumber: PHONE, swipeConfirmed: true });
    expect(res.status).toBe(200);
    expect((await verify(auth, started.purchaseId)).body.status).toBe('confirmed');
  });

  it('decline → declined efter verify', async () => {
    const { auth, started, simId } = await start('mobilepay');
    const res = await request(t.app).post(sim(simId, '/decline')).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('declined');
    expect((await verify(auth, started.purchaseId)).body.status).toBe('declined');
  });

  it('en afgjort simuleret betaling kan ikke godkendes igen → 409 ALREADY_SETTLED', async () => {
    const { auth, simId } = await start('mobilepay');
    await request(t.app).post(sim(simId, '/decline')).set(auth);
    const res = await request(t.app)
      .post(sim(simId, '/authorize'))
      .set(auth)
      .send({ phoneNumber: PHONE, swipeConfirmed: true });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ALREADY_SETTLED');
  });

  it('mobilnummeret findes hverken i nogen tabel eller i den opsamlede log', async () => {
    const { auth, simId } = await start('mobilepay');
    await request(t.app)
      .post(sim(simId, '/authorize'))
      .set(auth)
      .send({ phoneNumber: '87654321', swipeConfirmed: false });
    await request(t.app)
      .post(sim(simId, '/authorize'))
      .set(auth)
      .send({ phoneNumber: '87654321', swipeConfirmed: true });

    expect(t.logs.text()).not.toContain('87654321');
    const { rows: tables } = await t.db.query(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );
    for (const { table_name: table } of tables) {
      const { rows } = await t.db.query(
        `SELECT count(*)::int AS n FROM "${table}" x WHERE row_to_json(x)::text LIKE '%87654321%'`,
      );
      expect(rows[0].n, `tabellen ${table}`).toBe(0);
    }
  });
});

// T040a: Telefon-linket til den simulerede Apple Pay (ændret 2026-12-09 efter browsertest).
describe('telefon-link til simuleret Apple Pay', () => {
  const link = (token, suffix = '') => `/api/payments/simulated/link/${token}${suffix}`;
  const tokenOf = (url) => new URL(url).pathname.split('/').pop();

  async function startApple() {
    const s = await start('apple_pay');
    const screen = await request(t.app).get(sim(s.simId)).set(s.auth);
    return { ...s, screen: screen.body, token: tokenOf(screen.body.approvalUrl) };
  }

  it('Apple Pay har approvalUrl til /wallet/{token} og salgsstedet; MobilePay har ingen link', async () => {
    const { screen } = await startApple();
    expect(screen.approvalUrl).toMatch(new RegExp(`^${t.config.PUBLIC_WEB_URL}/wallet/[^/]+$`));
    expect(screen.salesPoint).toBe('Kantinen');

    const mp = await start('mobilepay');
    const mpScreen = await request(t.app).get(sim(mp.simId)).set(mp.auth);
    expect(mpScreen.body.approvalUrl).toBeNull();
  });

  it('GET via linket virker uden login og giver arkets data', async () => {
    const { token, simId, started } = await startApple();
    const res = await request(t.app).get(link(token));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      simulatedPaymentId: simId,
      purchaseId: started.purchaseId,
      method: 'apple_pay',
      amountOre: 6190,
      status: 'created',
      salesPoint: 'Kantinen',
      banners: ['TESTMILJØ – ingen rigtige penge', 'Simuleret'],
    });
  });

  it('authorize via linket → authorized; betalingen er pending, indtil verify har kørt', async () => {
    const { token, auth, started } = await startApple();
    const res = await request(t.app)
      .post(link(token, '/authorize'))
      .send({ confirmation: 'biometric' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('authorized');

    const before = await request(t.app).get(`/api/lunch/purchases/${started.purchaseId}`).set(auth);
    expect(before.body.status).toBe('pending');
    expect((await verify(auth, started.purchaseId)).body.status).toBe('confirmed');
  });

  it('authorize via linket kræver en gyldig confirmation', async () => {
    const { token } = await startApple();
    const res = await request(t.app).post(link(token, '/authorize')).send({});
    expect(res.status).toBe(400);
  });

  it('decline via linket → declined efter verify', async () => {
    const { token, auth, started } = await startApple();
    const res = await request(t.app).post(link(token, '/decline'));
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('declined');
    expect((await verify(auth, started.purchaseId)).body.status).toBe('declined');
  });

  it('et ugyldigt eller ændret token → 404', async () => {
    const { token } = await startApple();
    expect((await request(t.app).get(link('ikke-et-token'))).status).toBe(404);
    const tampered = `${token.slice(0, -2)}${token.endsWith('A') ? 'B' : 'A'}x`;
    expect((await request(t.app).get(link(tampered))).status).toBe(404);
  });

  it('et udløbet token (efter 15 minutter) → 410 LINK_EXPIRED', async () => {
    const { token } = await startApple();
    t.clock.advance(16 * 60_000);
    try {
      const res = await request(t.app).get(link(token));
      expect(res.status).toBe(410);
      expect(res.body.code).toBe('LINK_EXPIRED');
      expect(
        (await request(t.app).post(link(token, '/authorize')).send({ confirmation: 'biometric' }))
          .status,
      ).toBe(410);
    } finally {
      t.clock.reset();
    }
  });

  it('linket kan ikke bruges som login, og et login-token virker ikke som link', async () => {
    const { token, auth } = await startApple();
    const me = await request(t.app).get('/api/me').set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(401);
    const loginToken = auth.Authorization.slice('Bearer '.length);
    expect((await request(t.app).get(link(loginToken))).status).toBe(404);
  });
});
