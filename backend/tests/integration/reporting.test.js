// T085: reporting-views til Tableau og rollen tableau_reader
// (FR-029, FR-032, FR-034, SC-007, SC-009, C5, C6, C11).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { XlsxExportAdapter } from '../../src/adapters/pos/XlsxExportAdapter.js';
import { createImportService } from '../../src/modules/import/import.service.js';
import { FIXTURE_DIR, VALID_FILE, buildFixtures } from '../fixtures/build-fixtures.js';
import { buyLunch, newGuest, setupLunchTest } from '../helpers/lunch.js';
import { existsSync } from 'node:fs';

// Onsdag den 9/9-2026 kl. 11.40 dansk tid (sommertid, UTC+2)
const NOW = '2026-09-09T09:40:00Z';

let ctx;
let t;
const purchases = {};

beforeAll(async () => {
  if (!existsSync(join(FIXTURE_DIR, VALID_FILE))) await buildFixtures();
  ctx = await setupLunchTest({ now: NOW });
  t = ctx.t;

  // Bekræftet kort (Nets testmiljø), bekræftet Apple Pay (simuleret), afvist og afventende.
  const card = await newGuest(t, { guestType: 'internal', confirmedBy: 'admin' });
  purchases.card = await buyLunch(ctx, card.auth);
  t.fake.setScenario(purchases.card.paymentId, 'charged');
  await request(t.app)
    .post(`/api/lunch/purchases/${purchases.card.purchaseId}/verify`)
    .set(card.auth);

  const apple = await newGuest(t);
  purchases.apple = await buyLunch(ctx, apple.auth, { method: 'apple_pay' });
  await request(t.app)
    .post(`/api/payments/simulated/${purchases.apple.checkout.simulatedPaymentId}/authorize`)
    .set(apple.auth)
    .send({ confirmation: 'biometric' });
  await request(t.app)
    .post(`/api/lunch/purchases/${purchases.apple.purchaseId}/verify`)
    .set(apple.auth);

  const declined = await newGuest(t);
  purchases.declined = await buyLunch(ctx, declined.auth);
  t.fake.setScenario(purchases.declined.paymentId, 'declined');
  await request(t.app)
    .post(`/api/lunch/purchases/${purchases.declined.purchaseId}/verify`)
    .set(declined.auth);

  const pending = await newGuest(t);
  purchases.pending = await buyLunch(ctx, pending.auth);

  const importer = createImportService({ db: t.db, adapter: new XlsxExportAdapter() });
  const res = await importer.importBuffer(
    await readFile(join(FIXTURE_DIR, VALID_FILE)),
    VALID_FILE,
  );
  expect(res.status).toBe('imported');
});

afterAll(async () => {
  await t?.close();
});

// row_to_json giver datoer som 'YYYY-MM-DD' og tal som tal, som Tableau ser dem.
const view = async (name, where = 'true', params = []) =>
  (
    await t.db.query(`SELECT row_to_json(v) AS r FROM reporting.${name} v WHERE ${where}`, params)
  ).rows.map((x) => x.r);

describe('reporting.v_sales', () => {
  it('én række pr. bekræftet frokostbetaling med danske visningsnavne', async () => {
    const app = await view('v_sales', `source = 'App'`);
    expect(app).toHaveLength(2);
    const card = app.find((r) => r.payment_method === 'Kort');
    expect(card).toMatchObject({
      source: 'App',
      is_test: 'Ja',
      payment_channel: 'Nets testmiljø',
      sales_type: 'Frokost',
      hub: 'HUB1',
      sales_point: 'Kantinen',
      guest_type: 'Intern',
      quantity: 1,
    });
    expect(Number(card.amount_ore)).toBe(3095);
    expect(Number(card.amount_dkk)).toBe(30.95);
    expect(card.sales_date).toBe('2026-09-09');
    expect(card.period_month).toBe('2026-09-01');
    expect(card.occurred_at_local).toBe('2026-09-09T11:40:00');

    const apple = app.find((r) => r.payment_method === 'Apple Pay');
    expect(apple).toMatchObject({
      payment_channel: 'Simuleret',
      guest_type: 'Ekstern',
      is_test: 'Ja',
    });
    expect(Number(apple.amount_ore)).toBe(6190);
  });

  it('historiske rækker har Historisk import, Nej og Ukendt', async () => {
    const hist = await view('v_sales', `source = 'Historisk import'`);
    expect(hist).toHaveLength(3);
    for (const r of hist) {
      expect(r).toMatchObject({
        is_test: 'Nej',
        payment_method: 'Ukendt',
        payment_channel: 'Ukendt',
        hub: 'HUB2',
        sales_point: 'Kantinen',
        period_month: '2026-09-01',
        sales_date: null,
        occurred_at_local: null,
      });
    }
    const internal = hist.find((r) => r.guest_type === 'Intern');
    expect(internal).toMatchObject({ sales_type: 'Frokost', quantity: 400 });
    expect(Number(internal.amount_ore)).toBe(1_238_000);
    expect(hist.find((r) => r.sales_type === 'Andet')).toMatchObject({ guest_type: 'Ukendt' });
  });

  it('afviste og afventende betalinger tælles ikke som salg', async () => {
    const all = await view('v_sales', `source = 'App'`);
    expect(all.every((r) => Number(r.amount_ore) !== 0)).toBe(true);
    expect(all).toHaveLength(2);
  });
});

describe('reporting.v_app_payments', () => {
  it('har alle appbetalinger med status som visningsnavn', async () => {
    const rows = await view('v_app_payments');
    expect(rows.map((r) => r.status).sort()).toEqual(
      ['Afventer bekræftelse', 'Afvist', 'Betalt', 'Betalt'].sort(),
    );
    for (const r of rows) {
      expect(r).toMatchObject({ source: 'App', is_test: 'Ja', purpose: 'Frokost' });
    }
  });
});

describe('reporting.v_daily_sales', () => {
  it('har frokoster pr. HUB, salgssted og dag for begge kilder', async () => {
    const app = await view('v_daily_sales', `source = 'App'`);
    expect(app).toEqual([
      expect.objectContaining({
        hub: 'HUB1',
        sales_point: 'Kantinen',
        sales_date: '2026-09-09',
        lunches: 2,
      }),
    ]);
    const hist = await view('v_daily_sales', `source = 'Historisk import'`);
    const total = hist.reduce((sum, r) => sum + Number(r.lunches), 0);
    expect(total).toBe(400 + 250); // kun frokost-PLU'er, ikke kaffe
    expect(hist.every((r) => r.hub === 'HUB2')).toBe(true);
    // 1/9-2026 er en tirsdag: 20 intern + 25 ekstern
    expect(Number(hist.find((r) => r.sales_date === '2026-09-01').lunches)).toBe(45);
  });
});

describe('reporting.v_quarter_activity', () => {
  it('har 12 kvarterer 11.00–13.45 pr. salgssted og måned', async () => {
    const rows = await view(
      'v_quarter_activity',
      `source = 'Historisk import' ORDER BY quarter_start`,
    );
    expect(rows.map((r) => r.quarter_start)).toEqual([
      '11.00',
      '11.15',
      '11.30',
      '11.45',
      '12.00',
      '12.15',
      '12.30',
      '12.45',
      '13.00',
      '13.15',
      '13.30',
      '13.45',
    ]);
    expect(rows[0]).toMatchObject({
      hub: 'HUB2',
      sales_point: 'Kantinen',
      period_month: '2026-09-01',
    });
    expect(Number(rows[0].transactions)).toBe(40);
    // 10.45 ligger uden for vinduet og er ikke med.
    expect(rows.reduce((s, r) => s + Number(r.transactions), 0)).toBe(
      40 + 62 + 81 + 77 + 70 + 51 + 30 + 18 + 9 + 6 + 3 + 1,
    );
  });

  it('appens betalinger har også 12 kvarterer, med 0 hvor der intet er', async () => {
    const rows = await view('v_quarter_activity', `source = 'App' ORDER BY quarter_start`);
    expect(rows).toHaveLength(12);
    expect(Number(rows.find((r) => r.quarter_start === '11.30').transactions)).toBe(2);
    expect(rows.filter((r) => Number(r.transactions) === 0)).toHaveLength(11);
  });
});

describe('reporting.v_sales_points', () => {
  it('viser antal salgssteder pr. HUB (HUB1 har tre)', async () => {
    const rows = await view('v_sales_points', `hub = 'HUB1'`);
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => Number(r.sales_points_in_hub) === 3)).toBe(true);
  });
});

describe('tableau_reader', () => {
  const password = process.env.TABLEAU_READER_PASSWORD;
  let reader;

  beforeAll(async () => {
    if (!password) return;
    reader = new pg.Client({
      host: t.config.DB_HOST,
      port: t.config.DB_PORT,
      user: 'tableau_reader',
      password,
      database: t.config.POSTGRES_DB,
    });
    await reader.connect();
  });

  afterAll(async () => {
    await reader?.end();
  });

  it.skipIf(!password)('kan læse alle views i reporting', async () => {
    for (const v of [
      'v_sales',
      'v_app_payments',
      'v_daily_sales',
      'v_quarter_activity',
      'v_sales_points',
    ]) {
      const { rows } = await reader.query(`SELECT count(*)::int AS n FROM reporting.${v}`);
      expect(rows[0].n).toBeGreaterThan(0);
    }
  });

  it.skipIf(!password)('INSERT og UPDATE afvises', async () => {
    await expect(
      reader.query(`INSERT INTO reporting.v_sales_points (hub) VALUES ('X')`),
    ).rejects.toThrow(/permission denied|read-only|cannot insert/i);
    await expect(reader.query(`UPDATE reporting.v_sales SET quantity = 2`)).rejects.toThrow(
      /permission denied|read-only|cannot update/i,
    );
  });

  it.skipIf(!password)('SELECT på public.payments afvises', async () => {
    await expect(reader.query(`SELECT * FROM public.payments`)).rejects.toThrow(
      /permission denied/i,
    );
  });

  it.skipIf(!password)('transaktionerne er skrivebeskyttede', async () => {
    const { rows } = await reader.query(`SHOW default_transaction_read_only`);
    expect(rows[0].default_transaction_read_only).toBe('on');
  });
});
