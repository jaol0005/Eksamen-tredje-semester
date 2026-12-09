// T029: PaymentService mod FakeNetsGateway med en test-handler for purpose = 'lunch'
// (FR-011–FR-014, FR-016, SC-003, C2, C9, C10, C11).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeNetsGateway } from '../../src/adapters/payment-gateway/FakeNetsGateway.js';
import { createGatewayRouter } from '../../src/adapters/payment-gateway/GatewayRouter.js';
import { DatabaseUnavailableError, GatewayTimeoutError } from '../../src/http/errors.js';
import { createClock } from '../../src/lib/clock.js';
import { createPaymentService } from '../../src/modules/payments/payment.service.js';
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

// Korte timeouts, så testene kører hurtigt.
const config = testConfig({ NETS_TIMEOUT_MS: '300', DB_LOCK_TIMEOUT_MS: '500' });

let db;
let fake;
let logs;
let payments;
let handler;
let userId;
let salesPointId;

const newPayment = (opts = {}) =>
  createPendingPayment({ db, payments }, { userId, salesPointId, ...opts });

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

beforeEach(() => {
  fake = new FakeNetsGateway();
  logs = createLogCapture();
  const router = createGatewayRouter({ config, gateways: { fake } });
  payments = createPaymentService({
    db,
    router,
    clock: createClock(),
    logger: logs.logger,
    config,
  });
  handler = registerTestLunchHandler(payments);
});

describe('start og openCheckout', () => {
  it('start(tx, …) opretter en afventende betaling uden at kalde gatewayen', async () => {
    const { paymentId } = await newPayment({ openCheckout: false });
    expect(fake.calls.createPayment).toHaveLength(0);
    const row = await getPaymentRow(db, paymentId);
    expect(row).toMatchObject({
      status: 'pending',
      purpose: 'lunch',
      method: 'card',
      channel: 'nets_test',
      amount_ore: 6190,
      guest_type: 'external',
      source: 'app',
      is_test: true,
      gateway_payment_id: null,
    });
  });

  it('openCheckout efter commit kalder createPayment med sider fra handlerens checkoutInfo', async () => {
    const { paymentId, checkout } = await newPayment();
    const recordId = handler.recordIds.get(paymentId);
    expect(fake.calls.createPayment).toHaveLength(1);
    expect(fake.calls.createPayment[0]).toMatchObject({
      paymentId,
      amountOre: 6190,
      method: 'card',
      pageUrl: `${config.PUBLIC_WEB_URL}/pay/${recordId}`,
      returnUrl: `${config.PUBLIC_WEB_URL}/lunch/return?purchaseId=${recordId}`,
    });
    expect(checkout).toMatchObject({
      type: 'nets_embedded',
      purchaseId: recordId,
      amountOre: 6190,
      returnUrl: `${config.PUBLIC_WEB_URL}/lunch/return?purchaseId=${recordId}`,
    });
    expect(checkout.banners).toEqual(['TESTMILJØ – ingen rigtige penge', 'Nets testmiljø']);
    expect((await getPaymentRow(db, paymentId)).gateway_payment_id).toBe(checkout.netsPaymentId);
  });

  it('openCheckout igen opretter ikke en ny betaling hos gatewayen', async () => {
    const { paymentId, checkout } = await newPayment();
    const again = await payments.openCheckout(paymentId);
    expect(fake.calls.createPayment).toHaveLength(1);
    expect(again.netsPaymentId).toBe(checkout.netsPaymentId);
  });

  it('timeout ved oprettelsen hos gatewayen giver GatewayTimeoutError, og betalingen afventer', async () => {
    fake.nextBehaviour = { createDelayMs: 1000 };
    const { paymentId } = await newPayment({ openCheckout: false });
    await expect(payments.openCheckout(paymentId)).rejects.toBeInstanceOf(GatewayTimeoutError);
    expect((await getPaymentRow(db, paymentId)).status).toBe('pending');
  });
});

describe('verify', () => {
  it('charged → confirmed og præcis én række i payment_confirmations', async () => {
    const { paymentId } = await newPayment();
    fake.setScenario(paymentId, 'charged');
    const result = await payments.verify(paymentId, 'return');
    expect(result.status).toBe('confirmed');
    expect(await countConfirmations(db, paymentId)).toBe(1);
    const { rows } = await db.query(`SELECT * FROM payment_confirmations WHERE payment_id = $1`, [
      paymentId,
    ]);
    expect(rows[0]).toMatchObject({ verified_amount_ore: 6190, verified_via: 'return' });
    expect(handler.confirmed).toEqual([paymentId]);
  });

  it('reserved_only → ét charge med Idempotency-Key = payments.id og derefter confirmed', async () => {
    const { paymentId } = await newPayment();
    fake.setScenario(paymentId, 'reserved_only');
    const result = await payments.verify(paymentId, 'return');
    expect(result.status).toBe('confirmed');
    expect(fake.calls.charge).toHaveLength(1);
    expect(fake.calls.charge[0]).toMatchObject({ amountOre: 6190, idempotencyKey: paymentId });
    expect(await countConfirmations(db, paymentId)).toBe(1);
  });

  it('declined → declined uden bekræftelse', async () => {
    const { paymentId } = await newPayment();
    fake.setScenario(paymentId, 'declined');
    expect((await payments.verify(paymentId, 'return')).status).toBe('declined');
    expect(await countConfirmations(db, paymentId)).toBe(0);
    expect(handler.confirmed).toEqual([]);
  });

  it('cancelled → cancelled uden bekræftelse', async () => {
    const { paymentId } = await newPayment();
    fake.setScenario(paymentId, 'cancelled');
    expect((await payments.verify(paymentId, 'return')).status).toBe('cancelled');
    expect(await countConfirmations(db, paymentId)).toBe(0);
  });

  it('reserved_only, hvor beløbet ikke kan trækkes → fortsat pending', async () => {
    const { paymentId } = await newPayment();
    fake.setBehaviour(paymentId, { scenario: 'reserved_only', chargeFails: true });
    expect((await payments.verify(paymentId, 'return')).status).toBe('pending');
    expect(await countConfirmations(db, paymentId)).toBe(0);
  });

  it.each(['amount_mismatch', 'reference_mismatch'])(
    '%s → declined med status_reason amount_mismatch, cancel kaldt og kritisk log med paymentId',
    async (scenario) => {
      const { paymentId } = await newPayment();
      fake.setScenario(paymentId, scenario);
      const result = await payments.verify(paymentId, 'webhook', { requestId: 'req-test-1' });
      expect(result.status).toBe('declined');
      expect(result.status_reason).toBe('amount_mismatch');
      expect(await countConfirmations(db, paymentId)).toBe(0);
      expect(fake.countCalls('cancel', paymentId)).toBe(1);
      const critical = logs.entries().filter((e) => e.level >= 50 && e.paymentId === paymentId);
      expect(critical).toHaveLength(1);
      expect(critical[0]).toMatchObject({ requestId: 'req-test-1' });
      expect(critical[0].time).toBeTruthy();
    },
  );

  it('gatewayen svarer for sent → fortsat pending', async () => {
    const { paymentId } = await newPayment();
    fake.setBehaviour(paymentId, { scenario: 'charged', delayMs: 1000 });
    expect((await payments.verify(paymentId, 'return')).status).toBe('pending');
    expect(await countConfirmations(db, paymentId)).toBe(0);
  });

  it('rækken er låst af en anden forbindelse → DatabaseUnavailableError og ingen bekræftelse', async () => {
    const { paymentId } = await newPayment();
    fake.setScenario(paymentId, 'charged');
    const other = await db.connect();
    try {
      await other.query('BEGIN');
      await other.query('SELECT id FROM payments WHERE id = $1 FOR UPDATE', [paymentId]);
      await expect(payments.verify(paymentId, 'return')).rejects.toBeInstanceOf(
        DatabaseUnavailableError,
      );
    } finally {
      await other.query('ROLLBACK');
      other.release();
    }
    expect(await countConfirmations(db, paymentId)).toBe(0);
    expect((await getPaymentRow(db, paymentId)).status).toBe('pending');
  });

  it('fejl i onConfirmed → ingen bekræftelse og status pending; et senere verify bekræfter én gang', async () => {
    const { paymentId } = await newPayment();
    fake.setScenario(paymentId, 'reserved_only');
    handler.fail = true;
    await expect(payments.verify(paymentId, 'return')).rejects.toThrow('fejler med vilje');
    expect(await countConfirmations(db, paymentId)).toBe(0);
    expect((await getPaymentRow(db, paymentId)).status).toBe('pending');

    handler.fail = false;
    expect((await payments.verify(paymentId, 'status_poll')).status).toBe('confirmed');
    expect(await countConfirmations(db, paymentId)).toBe(1);
    // Beløbet blev trukket i første forsøg og trækkes ikke igen.
    expect(fake.calls.charge).toHaveLength(1);
    expect(handler.confirmed).toEqual([paymentId]);
  });

  it('10 samtidige verify → 1 bekræftelse og ét charge', async () => {
    const { paymentId } = await newPayment();
    fake.setScenario(paymentId, 'reserved_only');
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => payments.verify(paymentId, 'status_poll')),
    );
    for (const r of results) {
      if (r.status === 'rejected') expect(r.reason).toBeInstanceOf(DatabaseUnavailableError);
    }
    expect(results.some((r) => r.status === 'fulfilled' && r.value.status === 'confirmed')).toBe(
      true,
    );
    expect(await countConfirmations(db, paymentId)).toBe(1);
    expect(fake.calls.charge).toHaveLength(1);
    expect(handler.confirmed).toEqual([paymentId]);
  });

  it('en afgjort betaling ændres ikke', async () => {
    const { paymentId } = await newPayment();
    fake.setScenario(paymentId, 'charged');
    await payments.verify(paymentId, 'return');
    fake.setScenario(paymentId, 'declined');
    const again = await payments.verify(paymentId, 'webhook');
    expect(again.status).toBe('confirmed');
    await expect(payments.cancel(paymentId, 'guest_cancelled')).rejects.toMatchObject({
      status: 409,
      code: 'ALREADY_SETTLED',
    });
    await payments.expire(paymentId);
    expect((await getPaymentRow(db, paymentId)).status).toBe('confirmed');
    expect(await countConfirmations(db, paymentId)).toBe(1);
  });
});

describe('cancel', () => {
  it('annullerer hos gatewayen og sætter cancelled', async () => {
    const { paymentId } = await newPayment();
    fake.setScenario(paymentId, 'reserved_only');
    const result = await payments.cancel(paymentId, 'guest_cancelled');
    expect(result).toMatchObject({ status: 'cancelled', status_reason: 'guest_cancelled' });
    expect(fake.countCalls('cancel', paymentId)).toBe(1);
  });

  it('bekræfter i stedet, hvis gatewayen allerede har trukket beløbet', async () => {
    const { paymentId } = await newPayment();
    fake.setScenario(paymentId, 'charged');
    const result = await payments.cancel(paymentId, 'guest_cancelled');
    expect(result.status).toBe('confirmed');
    expect(await countConfirmations(db, paymentId)).toBe(1);
  });
});
