// Fase 2 T012: hjælpere til takeaways tests (C11). Appen kører med FakeNetsGateway og et fast
// ur. Standardtiden er mandag 7/12-2026 kl. 10.00 dansk tid, så dagens tidspunkter 15.00–16.45
// kan vælges.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { seed } from '../../seed/index.js';
import { danishLocalToUtc } from '../../src/lib/time.js';
import { createTestApp } from './app.js';
import { resetDatabase, testConfig } from './test-db.js';
import { createUserWithToken } from './users.js';

export const MONDAY = '2026-12-07';
export const DEFAULT_NOW = danishLocalToUtc(MONDAY, '10:00');

/** UTC-tidspunktet for et dansk klokkeslæt, som ISO-tekst (som PickupSlot.pickupAt). */
export const pickupAt = (date, time) => danishLocalToUtc(date, time).toISOString();

/**
 * Nulstiller databasen, kører seed (inkl. takeaway) og laver appen.
 * @param {{ now?: Date | string, config?: Record<string, string>, takeaway?: object }} [options]
 */
export async function setupTakeawayTest(options = {}) {
  await resetDatabase(testConfig(options.config));
  const t = createTestApp({ ...options, now: options.now ?? DEFAULT_NOW });
  const { hubIds, lunchId, takeaway } = await seed(t.db, { takeaway: options.takeaway });
  const { rows: salesPoints } = await t.db.query(
    `SELECT sp.id, sp.name, sp.pos_name, h.code AS hub_code
       FROM sales_points sp JOIN hubs h ON h.id = sp.hub_id ORDER BY sp.pos_name`,
  );
  const sp = (posName) => salesPoints.find((s) => s.pos_name === posName).id;
  return {
    t,
    hubIds,
    lunchId,
    products: takeaway.productIds,
    kantine: { HUB1: sp('HUB1 Kantinen'), HUB2: sp('HUB2 Kantinen'), HUB3: sp('HUB3 Kantinen') },
    kayis: sp('HUB1 Kayis'),
    madboderne: sp('HUB1 Madboderne'),
  };
}

/** Sætter det falske ur til et dansk klokkeslæt. */
export function setClockDanish(t, date, time) {
  t.clock.set(danishLocalToUtc(date, time));
}

export function newGuest(t, options = {}) {
  return createUserWithToken(t.db, { role: 'guest', ...options });
}

/** En gyldig bestilling til HUB1 Kantinen i dag kl. 15.00 med to retter. */
export function defaultOrder(ctx, overrides = {}) {
  return {
    salesPointId: ctx.kantine.HUB1,
    pickupAt: pickupAt(MONDAY, '15:00'),
    method: 'card',
    lines: [
      { productId: ctx.products['Dagens varme ret HUB1'], quantity: 2 },
      { productId: ctx.products.Globetrotter, quantity: 1 },
    ],
    ...overrides,
  };
}

/** POST /api/takeaway/orders. */
export function postOrder(t, auth, body, key = randomUUID()) {
  const req = request(t.app).post('/api/takeaway/orders').set(auth);
  if (key !== null) req.set('Idempotency-Key', key);
  return req.send(body);
}

/** Opretter en bestilling og fejler, hvis den ikke giver 201. */
export async function createOrder(ctx, auth, overrides = {}) {
  const res = await postOrder(ctx.t, auth, defaultOrder(ctx, overrides));
  if (res.status !== 201)
    throw new Error(`Bestilling gav ${res.status}: ${JSON.stringify(res.body)}`);
  return res.body;
}

export const verifyOrder = (t, auth, orderId) =>
  request(t.app).post(`/api/takeaway/orders/${orderId}/verify`).set(auth);

/** Opretter og betaler en bestilling (FakeNetsGateway: charged) og giver den betalte bestilling. */
export async function createPaidOrder(ctx, auth, overrides = {}) {
  const started = await createOrder(ctx, auth, overrides);
  ctx.t.fake.setScenario(started.paymentId, 'charged');
  const res = await verifyOrder(ctx.t, auth, started.orderId);
  if (res.body.status !== 'paid') throw new Error(`Betalingen gav ${JSON.stringify(res.body)}`);
  return { started, order: res.body };
}

export async function countRows(db, table, where = 'true', params = []) {
  const { rows } = await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`, params);
  return rows[0].n;
}
