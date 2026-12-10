// Køkkenets takeaway: oversigt og produktionsliste, Klar, Udleveret, Fortryd og udsolgt
// (FR-019–FR-024, R6, R7, R8). Personalet ser kun betalte bestillinger (fulfilment_status er sat)
// og kun gæstens navn.
import { ConflictError, NotFoundError } from '../../http/errors.js';
import { danishTimeHHMM, toDanishDate } from '../../lib/time.js';
import { toHub } from '../locations/location.service.js';
import { STATUS_LABEL, formatOrderNumber } from './status.js';

export const REFRESH_SECONDS = 10;

const STAFF_ORDER_SELECT = `
  SELECT o.id, o.order_number, o.pickup_at, o.pickup_date::text AS pickup_date,
         o.fulfilment_status, u.name AS guest_name, sp.name AS sales_point_name,
         (SELECT c.changed_at FROM takeaway_status_changes c
           WHERE c.order_id = o.id AND c.to_status = 'ready' AND c.undone_at IS NULL
           ORDER BY c.changed_at DESC LIMIT 1) AS ready_at,
         (SELECT c.changed_at FROM takeaway_status_changes c
           WHERE c.order_id = o.id AND c.to_status = 'collected' AND c.undone_at IS NULL
           ORDER BY c.changed_at DESC LIMIT 1) AS collected_at,
         EXISTS (SELECT 1 FROM takeaway_status_changes c
                  WHERE c.order_id = o.id AND c.actor = 'staff' AND c.undone_at IS NULL) AS has_staff_change
    FROM takeaway_orders o
    JOIN payments p ON p.id = o.payment_id
    JOIN users u ON u.id = p.user_id
    JOIN sales_points sp ON sp.id = o.sales_point_id`;

// Hændelser får et tidspunkt, der altid er efter bestillingens forrige, så "seneste" er entydig.
const INSERT_CHANGE = `
  INSERT INTO takeaway_status_changes (order_id, from_status, to_status, actor, actor_user_id, changed_at)
  VALUES ($1, $2, $3, $4, $5,
          GREATEST($6::timestamptz,
                   COALESCE((SELECT max(changed_at) + interval '1 millisecond'
                               FROM takeaway_status_changes WHERE order_id = $1), $6::timestamptz)))`;

/**
 * @param {{
 *   db: ReturnType<typeof import('../../db/index.js').createDb>,
 *   clock: { now(): Date },
 * }} deps
 */
export function createTakeawayStaffService({ db, clock }) {
  const today = () => toDanishDate(clock.now());

  async function linesFor(orderIds, q = db) {
    if (orderIds.length === 0) return [];
    const { rows } = await q.query(
      `SELECT l.order_id, l.product_id, pr.name AS product_name, l.quantity
         FROM takeaway_order_lines l JOIN products pr ON pr.id = l.product_id
        WHERE l.order_id = ANY($1) ORDER BY pr.name`,
      [orderIds],
    );
    return rows;
  }

  function toStaffOrder(row, lines) {
    return {
      orderId: row.id,
      orderNumber: formatOrderNumber(row.order_number),
      guestName: row.guest_name,
      salesPoint: row.sales_point_name,
      pickupAt: row.pickup_at.toISOString(),
      pickupTimeLocal: danishTimeHHMM(row.pickup_at),
      lines: lines
        .filter((l) => l.order_id === row.id)
        .map((l) => ({ productName: l.product_name, quantity: l.quantity })),
      status: row.fulfilment_status,
      statusLabel: STATUS_LABEL[row.fulfilment_status],
      readyAt: row.ready_at ? row.ready_at.toISOString() : null,
      collectedAt:
        row.fulfilment_status === 'collected' && row.collected_at
          ? row.collected_at.toISOString()
          : null,
      canUndo: row.has_staff_change && row.pickup_date === today(),
    };
  }

  async function staffOrder(orderId, q = db) {
    const { rows } = await q.query(`${STAFF_ORDER_SELECT} WHERE o.id = $1`, [orderId]);
    return toStaffOrder(rows[0], await linesFor([orderId], q));
  }

  const notFound = () =>
    new NotFoundError('Bestillingen findes ikke eller er ikke betalt. Opdatér oversigten.');

  /** Låser en betalt bestilling; 404, hvis den ikke findes eller ikke er betalt. */
  async function lockPaid(tx, orderId) {
    const { rows } = await tx.query(
      `SELECT id, fulfilment_status, pickup_date::text AS pickup_date
         FROM takeaway_orders WHERE id = $1 AND fulfilment_status IS NOT NULL FOR UPDATE`,
      [orderId],
    );
    if (!rows[0]) throw notFound();
    return rows[0];
  }

  function dayOver(order) {
    return new ConflictError(
      'PICKUP_DAY_OVER',
      order.pickup_date < today()
        ? 'Afhentningsdagen er slut. Bestillingen er ikke afhentet og kan ikke ændres.'
        : 'Bestillingen skal afhentes en anden dag og kan først markeres den dag.',
    );
  }

  return {
    /** Oversigten for en HUB og en dansk dato (standard: i dag) (FR-019–FR-021, FR-024). */
    async getOverview(hubId, date = today()) {
      const hub = await db.query(`SELECT id, code, name, active FROM hubs WHERE id = $1`, [hubId]);
      if (!hub.rows[0]) throw new NotFoundError("HUB'en findes ikke.");
      const { rows } = await db.query(
        `${STAFF_ORDER_SELECT}
          WHERE sp.hub_id = $1 AND o.pickup_date = $2 AND o.fulfilment_status IS NOT NULL
          ORDER BY o.pickup_at, o.order_number`,
        [hubId, date],
      );
      const lines = await linesFor(rows.map((r) => r.id));
      const orders = rows.map((r) => toStaffOrder(r, lines));

      const slots = [];
      for (const order of orders) {
        let slot = slots.at(-1);
        if (!slot || slot.pickupAt !== order.pickupAt) {
          slot = { pickupAt: order.pickupAt, timeLocal: order.pickupTimeLocal, orders: [] };
          slots.push(slot);
        }
        slot.orders.push(order);
      }

      const count = (ls) => {
        const map = new Map();
        for (const l of ls) {
          const item = map.get(l.product_id) ?? {
            productId: l.product_id,
            productName: l.product_name,
            quantity: 0,
          };
          item.quantity += l.quantity;
          map.set(l.product_id, item);
        }
        return [...map.values()].sort((a, b) => a.productName.localeCompare(b.productName, 'da'));
      };
      const bySlot = slots.map((s) => {
        const ids = new Set(s.orders.map((o) => o.orderId));
        return {
          pickupAt: s.pickupAt,
          timeLocal: s.timeLocal,
          items: count(lines.filter((l) => ids.has(l.order_id))),
        };
      });

      const soldOut = await db.query(
        `SELECT so.sales_point_id, so.product_id, pr.name
           FROM takeaway_sold_out so
           JOIN sales_points sp ON sp.id = so.sales_point_id
           JOIN products pr ON pr.id = so.product_id
          WHERE sp.hub_id = $1 AND so.sold_out_date = $2
          ORDER BY pr.name`,
        [hubId, date],
      );

      return {
        hub: toHub(hub.rows[0]),
        date,
        generatedAt: clock.now().toISOString(),
        refreshSeconds: REFRESH_SECONDS,
        slots,
        production: { total: count(lines), bySlot },
        soldOut: soldOut.rows.map((r) => ({
          salesPointId: r.sales_point_id,
          productId: r.product_id,
          productName: r.name,
        })),
      };
    },

    /** paid → ready. Allerede klar: uændret (200). Udleveret eller ikke afhentet: 409. */
    async markReady(staffUser, orderId) {
      return db.withTransaction(async (tx) => {
        const order = await lockPaid(tx, orderId);
        if (order.fulfilment_status === 'paid') {
          await tx.query(`UPDATE takeaway_orders SET fulfilment_status = 'ready' WHERE id = $1`, [
            orderId,
          ]);
          await tx.query(INSERT_CHANGE, [
            orderId,
            'paid',
            'ready',
            'staff',
            staffUser.id,
            clock.now(),
          ]);
        } else if (order.fulfilment_status !== 'ready') {
          throw new ConflictError(
            'INVALID_STATUS_CHANGE',
            order.fulfilment_status === 'collected'
              ? 'Bestillingen er allerede udleveret. Tryk "Fortryd", hvis det var en fejl.'
              : 'Bestillingen er ikke afhentet og kan ikke markeres som klar.',
          );
        }
        return staffOrder(orderId, tx);
      });
    },

    /** paid | ready → collected, kun på afhentningsdagen. Højst én udlevering (FR-022, FR-023). */
    async markCollected(staffUser, orderId) {
      return db.withTransaction(async (tx) => {
        const order = await lockPaid(tx, orderId);
        if (order.fulfilment_status === 'collected') {
          throw new ConflictError('ALREADY_COLLECTED', 'Allerede udleveret.');
        }
        if (order.fulfilment_status === 'not_collected' || order.pickup_date !== today()) {
          throw dayOver(order);
        }
        await tx.query(
          `UPDATE takeaway_orders SET fulfilment_status = 'collected'
            WHERE id = $1 AND fulfilment_status IN ('paid', 'ready') AND pickup_date = $2`,
          [orderId, today()],
        );
        await tx.query(INSERT_CHANGE, [
          orderId,
          order.fulfilment_status,
          'collected',
          'staff',
          staffUser.id,
          clock.now(),
        ]);
        return staffOrder(orderId, tx);
      });
    },

    /** Fortryder personalets seneste aktive markering samme dag (FR-022, R6). */
    async undoLast(_staffUser, orderId) {
      return db.withTransaction(async (tx) => {
        const order = await lockPaid(tx, orderId);
        if (order.pickup_date !== today()) throw dayOver(order);
        const { rows } = await tx.query(
          `SELECT id, from_status FROM takeaway_status_changes
            WHERE order_id = $1 AND actor = 'staff' AND undone_at IS NULL
            ORDER BY changed_at DESC LIMIT 1`,
          [orderId],
        );
        if (!rows[0]) {
          throw new ConflictError('NOTHING_TO_UNDO', 'Der er ingen markering at fortryde.');
        }
        await tx.query(`UPDATE takeaway_status_changes SET undone_at = $2 WHERE id = $1`, [
          rows[0].id,
          clock.now(),
        ]);
        await tx.query(`UPDATE takeaway_orders SET fulfilment_status = $2 WHERE id = $1`, [
          orderId,
          rows[0].from_status,
        ]);
        return staffOrder(orderId, tx);
      });
    },

    /** Markerer en ret som udsolgt (idempotent). 404, hvis salgsstedet ikke udleverer den. */
    async markSoldOut(staffUser, salesPointId, productId, date = today()) {
      const offered = await db.query(
        `SELECT 1 FROM takeaway_offerings WHERE sales_point_id = $1 AND product_id = $2`,
        [salesPointId, productId],
      );
      if (!offered.rows[0]) {
        throw new NotFoundError('Salgsstedet udleverer ikke retten.');
      }
      await db.query(
        `INSERT INTO takeaway_sold_out (sales_point_id, product_id, sold_out_date, marked_by, marked_at)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
        [salesPointId, productId, date, staffUser.id, clock.now()],
      );
    },

    /** Fjerner markeringen (idempotent). */
    async unmarkSoldOut(salesPointId, productId, date = today()) {
      await db.query(
        `DELETE FROM takeaway_sold_out
          WHERE sales_point_id = $1 AND product_id = $2 AND sold_out_date = $3`,
        [salesPointId, productId, date],
      );
    },
  };
}
