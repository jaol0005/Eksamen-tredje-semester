// Fælles opsætning til US1's tests: app med FakeNetsGateway og SimulatedWalletGateway,
// seed-data og hjælpere til frokostkøb.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { seed } from '../../seed/index.js';
import { createTestApp } from './app.js';
import { resetDatabase, testConfig } from './test-db.js';
import { createUserWithToken } from './users.js';

/**
 * Nulstiller testdatabasen, kører seed og laver appen.
 * @param {{ config?: Record<string, string> }} [options]
 */
export async function setupLunchTest(options = {}) {
  await resetDatabase(testConfig(options.config));
  const t = createTestApp(options);
  const { lunchId, hubIds } = await seed(t.db);
  const { rows: salesPoints } = await t.db.query(
    `SELECT sp.id, sp.name, h.code AS hub_code FROM sales_points sp JOIN hubs h ON h.id = sp.hub_id
      ORDER BY h.code, sp.name`,
  );
  const hub1SalesPoints = salesPoints.filter((sp) => sp.hub_code === 'HUB1');
  return { t, lunchId, hubIds, salesPoints, hub1SalesPoints, salesPointId: hub1SalesPoints[0].id };
}

/** En ny ekstern gæst med HUB1 som standard-HUB. */
export function newGuest(t, options = {}) {
  return createUserWithToken(t.db, { role: 'guest', ...options });
}

/**
 * POST /api/lunch/purchases.
 * @returns {Promise<import('supertest').Response>}
 */
export function postPurchase(t, auth, body, key = randomUUID()) {
  const req = request(t.app).post('/api/lunch/purchases').set(auth);
  if (key !== null) req.set('Idempotency-Key', key);
  return req.send(body);
}

/** Starter et køb og fejler, hvis det ikke giver 201. */
export async function buyLunch(ctx, auth, { method = 'card', salesPointId, key } = {}) {
  const res = await postPurchase(
    ctx.t,
    auth,
    { salesPointId: salesPointId ?? ctx.salesPointId, productId: ctx.lunchId, method },
    key,
  );
  if (res.status !== 201) {
    throw new Error(`Køb gav ${res.status}: ${JSON.stringify(res.body)}`);
  }
  return res.body;
}

/** Antal rækker i en tabel. */
export async function countRows(db, table, where = 'true', params = []) {
  const { rows } = await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`, params);
  return rows[0].n;
}
