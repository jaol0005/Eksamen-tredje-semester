// Fælles testopsætning: app med FakePaymentGateway og FakeMenuSource mod testdatabasen.
import request from 'supertest';
import { createPool, setPool, db, closeDb } from '../src/db/index.js';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { FakePaymentGateway } from '../src/adapters/payment-gateway/FakePaymentGateway.js';
import { seed, TEST_PASSWORD, TEST_USERS } from '../seed/index.js';
import { signToken } from '../src/middleware/auth.js';

export { TEST_PASSWORD, TEST_USERS };

// Medarbejdere hos lejerne (rollen guest). Eksterne gæster har ikke login (feedback 11/12).
export const USERS = {
  mette: 'mette@klp.test',
  ivan: 'ivan@klp.test',
  anna: 'anna@oerestad-raadgivning.test',
  staff1: 'personale.hub1@madkastellet.test',
  staff2: 'personale.hub2@madkastellet.test',
  admin: 'admin@madkastellet.test',
};

export function createTestContext(overrides = {}) {
  const cfg = loadConfig({ ...process.env, ...overrides });
  setPool(
    createPool({
      connectionString: cfg.DATABASE_URL,
      statementTimeoutMs: cfg.DB_STATEMENT_TIMEOUT_MS,
      connectTimeoutMs: cfg.DB_CONNECT_TIMEOUT_MS,
    }),
  );
  const gateway = new FakePaymentGateway();
  const { app, paymentService, modules } = createApp({ cfg, gateway });
  const ctx = { cfg, app, gateway, paymentService, modules, data: null };

  ctx.reset = async () => {
    gateway.reset();
    const client = await db().connect();
    try {
      const { rows } = await client.query(
        `SELECT string_agg(format('%I.%I', schemaname, tablename), ', ') AS t FROM pg_tables
         WHERE schemaname = 'public' AND tablename <> 'pgmigrations'`,
      );
      await client.query(`TRUNCATE ${rows[0].t} RESTART IDENTITY CASCADE`);
      await client.query('BEGIN');
      ctx.data = await seed(client, { passwordRounds: 4 });
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    return ctx.data;
  };

  ctx.tokenFor = (email) => {
    const u = TEST_USERS.find((x) => x.email === email);
    return signToken({ id: ctx.data.userIds[email], role: u.role });
  };
  ctx.api = () => request(app);
  ctx.as = (email) => {
    const token = ctx.tokenFor(email);
    const agent = request(app);
    const wrap = (method) => (url) => agent[method](url).set('Authorization', `Bearer ${token}`);
    return { get: wrap('get'), post: wrap('post'), patch: wrap('patch'), put: wrap('put'), delete: wrap('delete') };
  };
  ctx.close = () => closeDb();
  return ctx;
}
