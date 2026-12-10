// Fase 2 T019: Timeouts mod gatewayen og databasen (FR-015, C9, C10, C11).
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  countRows,
  createOrder,
  defaultOrder,
  newGuest,
  postOrder,
  setupTakeawayTest,
  verifyOrder,
} from '../helpers/takeaway.js';

let ctx;
let t;

beforeAll(async () => {
  ctx = await setupTakeawayTest({ config: { NETS_TIMEOUT_MS: '300', DB_LOCK_TIMEOUT_MS: '300' } });
  t = ctx.t;
});

afterAll(async () => {
  await t?.close();
});

describe('gatewayen svarer for sent', () => {
  it('504, bestillingen afventer og vises ikke for køkkenet; samme nøgle giver ikke en ny betaling; et senere verify gør den færdig', async () => {
    const { auth, user } = await newGuest(t);
    const staff = await newGuest(t, { role: 'staff' });
    const key = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
    t.fake.nextBehaviour = { createDelayMs: 1000 };
    const res = await postOrder(t, auth, defaultOrder(ctx), key);
    expect(res.status).toBe(504);
    expect(res.body.code).toBe('GATEWAY_TIMEOUT');

    const { rows } = await t.db.query(
      `SELECT o.id, p.id AS payment_id, p.status FROM takeaway_orders o JOIN payments p ON p.id = o.payment_id
        WHERE p.user_id = $1`,
      [user.id],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('pending');
    const order = await request(t.app).get(`/api/takeaway/orders/${rows[0].id}`).set(auth);
    expect(order.body.status).toBe('awaiting_payment');
    const overview = await request(t.app)
      .get(`/api/staff/takeaway/overview?hubId=${ctx.hubIds.HUB1}`)
      .set(staff.auth);
    expect(overview.body.slots.flatMap((s) => s.orders)).toHaveLength(0);

    // Gatewayen svarer igen: et nyt kald med samme nøgle åbner betalingen uden en ny betaling.
    t.fake.setBehaviour(rows[0].payment_id, { scenario: 'charged', createDelayMs: 0 });
    const retry = await postOrder(t, auth, defaultOrder(ctx), key);
    expect(retry.status).toBe(200);
    expect(retry.body.orderId).toBe(rows[0].id);
    expect(await countRows(t.db, 'payments', 'user_id = $1', [user.id])).toBe(1);

    expect((await verifyOrder(t, auth, rows[0].id)).body.status).toBe('paid');
  });
});

describe('databasen er låst', () => {
  it('lock_timeout under verify → 503, ingen bekræftelse og ingen betalt bestilling', async () => {
    const { auth } = await newGuest(t);
    const started = await createOrder(ctx, auth);
    t.fake.setScenario(started.paymentId, 'charged');
    const other = await t.db.connect();
    try {
      await other.query('BEGIN');
      await other.query('SELECT id FROM payments WHERE id = $1 FOR UPDATE', [started.paymentId]);
      const res = await verifyOrder(t, auth, started.orderId);
      expect(res.status).toBe(503);
      expect(res.body.code).toBe('SERVICE_UNAVAILABLE');
    } finally {
      await other.query('ROLLBACK');
      other.release();
    }
    expect(
      await countRows(t.db, 'payment_confirmations', 'payment_id = $1', [started.paymentId]),
    ).toBe(0);
    const { rows } = await t.db.query(
      `SELECT fulfilment_status FROM takeaway_orders WHERE id = $1`,
      [started.orderId],
    );
    expect(rows[0].fulfilment_status).toBeNull();
  });
});
