// Fælles hjælpere til betalingstestene: en test-handler for purpose = 'lunch' og oprettelse
// af betalinger gennem PaymentService (T029, T032, T034).
import { randomUUID } from 'node:crypto';

/**
 * Registrerer en test-handler for purpose = 'lunch'. Den kan bringes til at fejle i
 * onConfirmed, og den tæller kaldene.
 * @param {ReturnType<typeof import('../../src/modules/payments/payment.service.js').createPaymentService>} payments
 */
export function registerTestLunchHandler(payments) {
  const state = { fail: false, confirmed: [], recordIds: new Map() };
  payments.registerPurposeHandler('lunch', {
    async onConfirmed(tx, payment) {
      if (state.fail) throw new Error('Test-handleren fejler med vilje');
      state.confirmed.push(payment.id);
    },
    async checkoutInfo(paymentId) {
      let recordId = state.recordIds.get(paymentId);
      if (!recordId) {
        recordId = randomUUID();
        state.recordIds.set(paymentId, recordId);
      }
      return {
        recordId,
        pagePath: `/pay/${recordId}`,
        returnPath: `/lunch/return?purchaseId=${recordId}`,
        description: 'Frokost',
      };
    },
  });
  return state;
}

/** Id på et salgssted i HUB1 fra seed. */
export async function firstSalesPointId(db) {
  const { rows } = await db.query(
    `SELECT sp.id FROM sales_points sp JOIN hubs h ON h.id = sp.hub_id
      WHERE h.code = 'HUB1' ORDER BY sp.name LIMIT 1`,
  );
  return rows[0].id;
}

/**
 * Opretter en betaling med start(tx, …) og åbner checkout efter commit.
 * @returns {Promise<{ paymentId: string, checkout: any }>}
 */
export async function createPendingPayment(
  { db, payments },
  {
    userId,
    salesPointId,
    method = 'card',
    amountOre = 6190,
    guestType = 'external',
    openCheckout = true,
  },
) {
  const { paymentId } = await db.withTransaction((tx) =>
    payments.start(tx, {
      userId,
      salesPointId,
      purpose: 'lunch',
      guestType,
      method,
      amountOre,
      idempotencyKey: randomUUID(),
    }),
  );
  const checkout = openCheckout ? await payments.openCheckout(paymentId) : null;
  return { paymentId, checkout };
}

export async function getPaymentRow(db, paymentId) {
  const { rows } = await db.query(`SELECT * FROM payments WHERE id = $1`, [paymentId]);
  return rows[0];
}

export async function countConfirmations(db, paymentId) {
  const { rows } = await db.query(
    `SELECT count(*)::int AS n FROM payment_confirmations WHERE payment_id = $1`,
    [paymentId],
  );
  return rows[0].n;
}
