// Takeaways handler i betalingskernen (plan2.md K1–K2; FR-011, FR-013, FR-014, C2, C8, C9,
// research R1, R2). onConfirmed kører i samme transaktion som bekræftelsen: fejler den, rulles
// bekræftelsen, ordrenummeret og hændelsen tilbage, og betalingen afventer stadig.
import { NotFoundError } from '../../http/errors.js';
import { toDanishDate } from '../../lib/time.js';
import { nextOrderNumber } from './order-number.js';

/** Kun til tests (NODE_ENV=test): får onConfirmed til at kaste (fase 2 T018). */
export const takeawayTestHooks = { failOnConfirmed: false };

/**
 * @param {{
 *   db: { query: Function },
 *   clock: { now(): Date },
 *   logger?: import('pino').Logger,
 * }} deps
 * @returns {import('../payments/purpose-handlers.js').PurposeHandler}
 */
export function createTakeawayPurposeHandler({ db, clock, logger }) {
  return {
    async onConfirmed(tx, payment) {
      if (process.env.NODE_ENV === 'test' && takeawayTestHooks.failOnConfirmed) {
        throw new Error('Testfejl i takeaways onConfirmed');
      }
      const { rows } = await tx.query(
        `SELECT id, sales_point_id, pickup_date::text AS pickup_date
           FROM takeaway_orders WHERE payment_id = $1 AND fulfilment_status IS NULL FOR UPDATE`,
        [payment.id],
      );
      const order = rows[0];
      if (!order) {
        throw new Error(`Ingen ubetalt takeaway-bestilling for betalingen ${payment.id}`);
      }
      const number = await nextOrderNumber(tx, order.sales_point_id, order.pickup_date);
      const now = clock.now();
      const updated = await tx.query(
        `UPDATE takeaway_orders SET fulfilment_status = 'paid', order_number = $2
          WHERE payment_id = $1 AND fulfilment_status IS NULL`,
        [payment.id, number],
      );
      if (updated.rowCount !== 1) {
        throw new Error(`Takeaway-bestillingen for betalingen ${payment.id} blev ikke opdateret`);
      }
      await tx.query(
        `INSERT INTO takeaway_status_changes (order_id, from_status, to_status, actor, changed_at)
         VALUES ($1, NULL, 'paid', 'system', $2)`,
        [order.id, now],
      );
      if (order.pickup_date < toDanishDate(now)) {
        // Betalingen blev først bekræftet efter afhentningsdagen (fx afstemningsjobbet).
        logger?.error(
          { paymentId: payment.id, orderId: order.id, pickupDate: order.pickup_date },
          'Takeaway-betaling bekræftet efter afhentningsdagen',
        );
      }
    },

    async checkoutInfo(paymentId) {
      const { rows } = await db.query(`SELECT id FROM takeaway_orders WHERE payment_id = $1`, [
        paymentId,
      ]);
      if (!rows[0]) throw new NotFoundError('Bestillingen findes ikke.');
      const orderId = rows[0].id;
      return {
        recordId: orderId,
        pagePath: `/takeaway/card/${orderId}`,
        returnPath: `/takeaway/return?orderId=${orderId}`,
        description: 'Takeaway',
      };
    },
  };
}
