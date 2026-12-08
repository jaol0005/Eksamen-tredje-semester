// Fælles testopsætning: app med FakePaymentGateway og MemoryMailSender mod testdatabasen.
import request from 'supertest';
import { createPool, setPool, db, closeDb } from '../src/db/index.js';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { FakePaymentGateway } from '../src/adapters/payment-gateway/FakePaymentGateway.js';
import { MemoryMailSender } from '../src/adapters/mail/MailSender.js';
import { seed, TEST_PASSWORD, TEST_USERS } from '../seed/index.js';
import { signToken } from '../src/middleware/auth.js';

export { TEST_PASSWORD, TEST_USERS };

export const USERS = {
  external: 'gaest.ekstern@madkastellet.test',
  internal: 'gaest.intern@klp.test',
  declared: 'gaest.angivet@madkastellet.test',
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
  const mailSender = new MemoryMailSender();
  const { app, paymentService, modules } = createApp({ cfg, gateway, mailSender });
  const ctx = { cfg, app, gateway, mailSender, paymentService, modules, data: null };

  ctx.reset = async () => {
    gateway.reset();
    mailSender.sent = [];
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
