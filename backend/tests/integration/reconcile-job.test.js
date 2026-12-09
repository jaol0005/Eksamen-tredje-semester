// T032: Afstemningsjobbet med falsk ur (FR-014, R5, C11).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeNetsGateway } from '../../src/adapters/payment-gateway/FakeNetsGateway.js';
import { createGatewayRouter } from '../../src/adapters/payment-gateway/GatewayRouter.js';
import { createClock } from '../../src/lib/clock.js';
import { createPaymentService } from '../../src/modules/payments/payment.service.js';
import { createReconcileJob } from '../../src/modules/payments/reconcile-job.js';
import { seed } from '../../seed/index.js';
import { createLogCapture } from '../helpers/log-capture.js';
import {
  countConfirmations,
  createPendingPayment,
  firstSalesPointId,
  getPaymentRow,
  registerTestLunchHandler,
} from '../helpers/payments.js';
import { createTestDb, resetDatabase, testConfig } from '../helpers/test-db.js';
import { createUser } from '../helpers/users.js';

const config = testConfig({ NETS_TIMEOUT_MS: '2000', PENDING_EXPIRY_MINUTES: '15' });
const MINUTE = 60_000;

let db;
let fake;
let clock;
let payments;
let job;
let userId;
let salesPointId;

beforeAll(async () => {
  await resetDatabase(config);
  db = createTestDb(config);
  await seed(db);
  userId = (await createUser(db)).id;
  salesPointId = await firstSalesPointId(db);
});

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  // Hver test starter uden afventende betalinger fra tidligere tests.
  await db.query(
    `UPDATE payments SET status = 'cancelled', settled_at = now() WHERE status = 'pending'`,
  );
  fake = new FakeNetsGateway();
  clock = createClock('2026-09-15T09:30:00Z');
  const { logger } = createLogCapture();
  const router = createGatewayRouter({ config, gateways: { fake } });
  payments = createPaymentService({ db, router, clock, logger, config });
  registerTestLunchHandler(payments);
  job = createReconcileJob({ db, payments, clock, config, logger });
});

const newPayment = () => createPendingPayment({ db, payments }, { userId, salesPointId });

describe('reconcile-job', () => {
  it('efter 16 minutter bliver en afventende betaling expired, og cancel er kaldt', async () => {
    const { paymentId } = await newPayment();
    fake.setScenario(paymentId, 'reserved_only');
    clock.advance(16 * MINUTE);
    await job.runOnce();
    const row = await getPaymentRow(db, paymentId);
    expect(row.status).toBe('expired');
    expect(fake.countCalls('cancel', paymentId)).toBe(1);
    expect(fake.calls.charge).toHaveLength(0);
    expect(await countConfirmations(db, paymentId)).toBe(0);
  });

  it('er beløbet trukket hos gatewayen, bliver betalingen confirmed i stedet', async () => {
    const { paymentId } = await newPayment();
    fake.setScenario(paymentId, 'charged');
    clock.advance(16 * MINUTE);
    await job.runOnce();
    expect((await getPaymentRow(db, paymentId)).status).toBe('confirmed');
    expect(await countConfirmations(db, paymentId)).toBe(1);
    const { rows } = await db.query(
      `SELECT verified_via FROM payment_confirmations WHERE payment_id = $1`,
      [paymentId],
    );
    expect(rows[0].verified_via).toBe('reconcile_job');
    expect(fake.countCalls('cancel', paymentId)).toBe(0);
  });

  it('verificerer betalinger, der har afventet i over 20 sekunder', async () => {
    const { paymentId } = await newPayment();
    fake.setScenario(paymentId, 'charged');
    clock.advance(10_000);
    await job.runOnce();
    expect((await getPaymentRow(db, paymentId)).status).toBe('pending');
    clock.advance(15_000);
    await job.runOnce();
    expect((await getPaymentRow(db, paymentId)).status).toBe('confirmed');
  });

  it('ved to samtidige runOnce() arbejder kun det ene', async () => {
    const { paymentId } = await newPayment();
    fake.setBehaviour(paymentId, { scenario: 'charged', delayMs: 300 });
    clock.advance(30_000);
    const results = await Promise.all([job.runOnce(), job.runOnce()]);
    expect(results.filter((r) => r.skipped)).toHaveLength(1);
    expect(results.filter((r) => !r.skipped)).toHaveLength(1);
    expect(fake.countCalls('getPayment', paymentId)).toBe(1);
    expect((await getPaymentRow(db, paymentId)).status).toBe('confirmed');
  });
});
