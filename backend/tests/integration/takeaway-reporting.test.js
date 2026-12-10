// Fase 2 T061: Takeaway i reporting (FR-028, FR-030, SC-006, GAP G4, C5, C6).
import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { XlsxExportAdapter } from '../../src/adapters/pos/XlsxExportAdapter.js';
import { createImportService } from '../../src/modules/import/import.service.js';
import { buildTakeawayWorkbook } from '../fixtures/build-fixtures.js';
import {
  MONDAY,
  createOrder,
  createPaidOrder,
  newGuest,
  pickupAt,
  setupTakeawayTest,
} from '../helpers/takeaway.js';

let ctx;
let t;
const orders = {};

beforeAll(async () => {
  ctx = await setupTakeawayTest();
  t = ctx.t;
  const staff = (await newGuest(t, { role: 'staff' })).auth;
  const guest = await newGuest(t, { guestType: 'internal', confirmedBy: 'admin' });
  orders.collected = await createPaidOrder(ctx, guest.auth, {
    pickupAt: pickupAt(MONDAY, '16:00'),
  });
  await request(t.app)
    .post(`/api/staff/takeaway/orders/${orders.collected.started.orderId}/collect`)
    .set(staff);
  // Simuleret Apple Pay: godkendes i den simulerede wallet og verificeres derefter.
  const apple = await newGuest(t);
  const started = await createOrder(ctx, apple.auth, {
    method: 'apple_pay',
    lines: [{ productId: ctx.products.Sprout, quantity: 1 }],
  });
  await request(t.app)
    .post(`/api/payments/simulated/${started.checkout.simulatedPaymentId}/authorize`)
    .set(apple.auth)
    .send({ confirmation: 'biometric' });
  await request(t.app).post(`/api/takeaway/orders/${started.orderId}/verify`).set(apple.auth);
  // Ikke betalt: tælles aldrig som salg.
  await createOrder(ctx, (await newGuest(t)).auth);
  // Ikke afhentet
  orders.notCollected = await createPaidOrder(ctx, (await newGuest(t)).auth, {
    salesPointId: ctx.kantine.HUB2,
    lines: [{ productId: ctx.products.Homebound, quantity: 1 }],
  });
  await t.db.query(`UPDATE takeaway_orders SET fulfilment_status = 'not_collected' WHERE id = $1`, [
    orders.notCollected.started.orderId,
  ]);
  const importer = createImportService({ db: t.db, adapter: new XlsxExportAdapter() });
  await importer.importBuffer(
    await buildTakeawayWorkbook({ inTotal: true }),
    'HUB2 Kantinen 2026-10-01 - 2026-10-31.xlsx',
  );
});

afterAll(async () => {
  await t?.close();
});

const view = async (name, where = 'true', params = []) =>
  (
    await t.db.query(`SELECT row_to_json(v) AS r FROM reporting.${name} v WHERE ${where}`, params)
  ).rows.map((x) => x.r);

describe('reporting.v_sales', () => {
  it('en betalt bestilling med to linjer giver to Takeaway-rækker og ingen Frokost-række', async () => {
    const rows = await view('v_sales', `source = 'App'`);
    expect(rows.every((r) => r.sales_type === 'Takeaway')).toBe(true);
    const collected = rows.filter((r) => r.hub === 'HUB1' && r.payment_method === 'Kort');
    expect(collected.map((r) => [r.quantity, r.amount_ore]).sort()).toEqual([
      [1, 4000],
      [2, 8000],
    ]);
    expect(collected[0]).toMatchObject({
      is_test: 'Ja',
      guest_type: 'Intern',
      payment_channel: 'Nets testmiljø',
      fulfilment_status: 'Udleveret',
      pickup_hub: 'HUB1',
      sales_date: MONDAY,
    });
    expect(rows.find((r) => r.payment_method === 'Apple Pay')).toMatchObject({
      payment_channel: 'Simuleret',
      fulfilment_status: 'Betalt',
    });
    // 2 + 1 + 1 linjer i betalte bestillinger; den ubetalte er ikke med.
    expect(rows).toHaveLength(4);
  });

  it('v_daily_sales tæller ikke takeaway som frokost', async () => {
    expect(await view('v_daily_sales', `source = 'App'`)).toEqual([]);
  });

  it('historiske takeaway-rækker har pickup_hub fra varenavnet eller "Ukendt"', async () => {
    const rows = await view('v_sales', `source = 'Historisk import' AND sales_type = 'Takeaway'`);
    expect(rows).toHaveLength(4);
    expect(rows.map((r) => r.pickup_hub).sort()).toEqual(['HUB1', 'HUB3', 'Ukendt', 'Ukendt']);
    expect(rows.every((r) => r.hub === 'HUB2' && r.fulfilment_status === null)).toBe(true);
    const lunch = await view('v_sales', `source = 'Historisk import' AND sales_type = 'Frokost'`);
    expect(lunch.map((r) => r.quantity).sort()).toEqual([100, 50].sort());
  });
});

describe('reporting.v_app_payments', () => {
  it('purpose viser Takeaway for takeaway-betalinger', async () => {
    const rows = await view('v_app_payments');
    expect(rows.map((r) => r.purpose)).toEqual(rows.map(() => 'Takeaway'));
    expect(rows).toHaveLength(4);
  });
});

describe('reporting.v_takeaway_orders', () => {
  it('én række pr. bestilling i alle statusser, med Udleveret og Ikke afhentet adskilt', async () => {
    const rows = await view('v_takeaway_orders');
    expect(rows.map((r) => r.status).sort()).toEqual(
      ['Afventer betaling', 'Betalt', 'Ikke afhentet', 'Udleveret'].sort(),
    );
    const c = rows.find((r) => r.status === 'Udleveret');
    expect(c).toMatchObject({
      order_id: orders.collected.started.orderId,
      source: 'App',
      is_test: 'Ja',
      hub: 'HUB1',
      sales_point: 'Kantinen',
      guest_type: 'Intern',
      payment_method: 'Kort',
      payment_channel: 'Nets testmiljø',
      amount_ore: 12000,
      quantity: 3,
      pickup_at_local: '2026-12-07T16:00:00',
      pickup_date: MONDAY,
      ordered_at_local: '2026-12-07T10:00:00',
    });
    expect(c.collected_at_local).toBe('2026-12-07T10:00:00');
    expect(rows.find((r) => r.status === 'Ikke afhentet').collected_at_local).toBeNull();
  });
});

describe('tableau_reader', () => {
  const password = process.env.TABLEAU_READER_PASSWORD;

  it.skipIf(!password)('SELECT på v_takeaway_orders virker, og INSERT giver en fejl', async () => {
    const reader = new pg.Client({
      host: t.config.DB_HOST,
      port: t.config.DB_PORT,
      user: 'tableau_reader',
      password,
      database: t.config.POSTGRES_DB,
    });
    await reader.connect();
    try {
      const { rows } = await reader.query(
        `SELECT count(*)::int AS n FROM reporting.v_takeaway_orders`,
      );
      expect(rows[0].n).toBe(4);
      await expect(
        reader.query(
          `INSERT INTO reporting.v_takeaway_orders (order_id) VALUES (gen_random_uuid())`,
        ),
      ).rejects.toThrow(/permission denied|read-only|cannot insert/i);
    } finally {
      await reader.end();
    }
  });
});
