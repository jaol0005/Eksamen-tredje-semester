// T034: Webhooket fra Nets udløser kun verify(); indholdet bruges aldrig som status
// (FR-011, FR-013, SC-003, C2, C11).
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../seed/index.js';
import { createTestApp } from '../helpers/app.js';
import {
  countConfirmations,
  createPendingPayment,
  firstSalesPointId,
  getPaymentRow,
  registerTestLunchHandler,
} from '../helpers/payments.js';
import { resetDatabase, testConfig } from '../helpers/test-db.js';
import { createUser } from '../helpers/users.js';

let t;
let userId;
let salesPointId;

beforeAll(async () => {
  await resetDatabase(testConfig());
  t = createTestApp();
  await seed(t.db);
  registerTestLunchHandler(t.services.payments);
  userId = (await createUser(t.db)).id;
  salesPointId = await firstSalesPointId(t.db);
});

afterAll(async () => {
  await t?.close();
});

beforeEach(() => t.fake.reset());

const newPayment = () =>
  createPendingPayment({ db: t.db, payments: t.services.payments }, { userId, salesPointId });

const webhook = (gatewayPaymentId, auth = t.config.NETS_WEBHOOK_AUTH) =>
  request(t.app)
    .post('/api/payments/webhooks/nets')
    .set('Authorization', auth)
    .send({
      id: 'evt-1',
      event: 'payment.charge.created.v2',
      data: { paymentId: gatewayPaymentId, amount: { amount: 6190, currency: 'DKK' } },
    });

describe('POST /api/payments/webhooks/nets', () => {
  it('forkert Authorization → 401 og intet verify', async () => {
    const { paymentId, checkout } = await newPayment();
    t.fake.setScenario(paymentId, 'charged');
    const res = await webhook(checkout.netsPaymentId, 'forkert');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
    expect(t.fake.calls.getPayment).toHaveLength(0);
    expect((await getPaymentRow(t.db, paymentId)).status).toBe('pending');
  });

  it('manglende Authorization → 401', async () => {
    const res = await request(t.app)
      .post('/api/payments/webhooks/nets')
      .send({ event: 'payment.charge.created.v2', data: { paymentId: 'x' } });
    expect(res.status).toBe(401);
  });

  it('et webhook, der siger "charged", mens gatewayen siger declined → declined', async () => {
    const { paymentId, checkout } = await newPayment();
    t.fake.setScenario(paymentId, 'declined');
    const res = await webhook(checkout.netsPaymentId);
    expect(res.status).toBe(200);
    expect((await getPaymentRow(t.db, paymentId)).status).toBe('declined');
    expect(await countConfirmations(t.db, paymentId)).toBe(0);
  });

  it('samme webhook 5 gange → 1 række i payment_confirmations', async () => {
    const { paymentId, checkout } = await newPayment();
    t.fake.setScenario(paymentId, 'reserved_only');
    for (let i = 0; i < 5; i++) {
      expect((await webhook(checkout.netsPaymentId)).status).toBe(200);
    }
    expect((await getPaymentRow(t.db, paymentId)).status).toBe('confirmed');
    expect(await countConfirmations(t.db, paymentId)).toBe(1);
    expect(t.fake.calls.charge).toHaveLength(1);
  });

  it('en ukendt betaling giver 200 uden at kalde gatewayen', async () => {
    const res = await webhook('ukendt-id');
    expect(res.status).toBe(200);
    expect(t.fake.calls.getPayment).toHaveLength(0);
  });
});
