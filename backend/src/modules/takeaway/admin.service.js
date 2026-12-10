// Admins takeaway-opsætning pr. salgssted (FR-025, FR-026, C9). Ingen funktion her rører
// takeaway_orders: oprettede bestillinger beholder salgssted, tidspunkt, retter og beløb.
import { NotFoundError, ValidationError } from '../../http/errors.js';
import { toSalesPoint } from '../locations/location.service.js';
import { toSettings } from './takeaway.service.js';

/** @param {{ db: ReturnType<typeof import('../../db/index.js').createDb>, clock: { now(): Date } }} deps */
export function createTakeawayAdminService({ db, clock }) {
  async function list(q = db, salesPointId = null) {
    const { rows } = await q.query(
      `SELECT sp.id, sp.hub_id, h.code AS hub_code, sp.name, sp.pos_name, sp.active,
              s.enabled, s.window_start, s.window_end, s.slot_minutes, s.order_cutoff, s.horizon_days,
              s.sales_point_id IS NOT NULL AS has_settings,
              COALESCE((SELECT array_agg(w.iso_weekday ORDER BY w.iso_weekday)
                          FROM takeaway_pickup_weekdays w WHERE w.sales_point_id = sp.id), '{}') AS weekdays,
              COALESCE((SELECT array_agg(o.product_id ORDER BY o.product_id)
                          FROM takeaway_offerings o WHERE o.sales_point_id = sp.id), '{}') AS offerings,
              COALESCE((SELECT json_agg(json_build_object('date', c.closed_date::text, 'note', c.note)
                                        ORDER BY c.closed_date)
                          FROM takeaway_closed_dates c WHERE c.sales_point_id = sp.id), '[]') AS closed
         FROM sales_points sp
         JOIN hubs h ON h.id = sp.hub_id
         LEFT JOIN takeaway_pickup_settings s ON s.sales_point_id = sp.id
        WHERE ($1::uuid IS NULL OR sp.id = $1)
        ORDER BY h.code, sp.name`,
      [salesPointId],
    );
    return rows.map((r) => ({
      salesPoint: toSalesPoint(r, { includePosName: true }),
      enabled: Boolean(r.enabled),
      settings: r.has_settings
        ? (({ enabled, windowStart, windowEnd, slotMinutes, orderCutoff, horizonDays }) => ({
            enabled,
            weekdays: r.weekdays.map(Number),
            windowStart,
            windowEnd,
            slotMinutes,
            orderCutoff,
            horizonDays,
          }))(toSettings(r))
        : null,
      offeringProductIds: r.offerings,
      closedDates: r.closed,
    }));
  }

  async function one(salesPointId, q = db) {
    const [sp] = await list(q, salesPointId);
    if (!sp) throw new NotFoundError('Salgsstedet findes ikke.');
    return sp;
  }

  async function requireSettings(q, salesPointId) {
    const { rows } = await q.query(
      `SELECT 1 FROM takeaway_pickup_settings WHERE sales_point_id = $1`,
      [salesPointId],
    );
    if (!rows[0]) {
      throw new ValidationError('Gem først afhentningstiderne for salgsstedet.', [
        { field: 'salesPointId', message: 'Salgsstedet har ingen afhentningsopsætning endnu.' },
      ]);
    }
  }

  return {
    listSalesPoints: () => list(),

    /** Opsætning og ugedage i én transaktion (FR-005, FR-006, FR-025). */
    async putSettings(salesPointId, s) {
      return db.withTransaction(async (tx) => {
        await one(salesPointId, tx);
        await tx.query(
          `INSERT INTO takeaway_pickup_settings
             (sales_point_id, enabled, window_start, window_end, slot_minutes, order_cutoff, horizon_days, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (sales_point_id) DO UPDATE SET
             enabled = EXCLUDED.enabled, window_start = EXCLUDED.window_start,
             window_end = EXCLUDED.window_end, slot_minutes = EXCLUDED.slot_minutes,
             order_cutoff = EXCLUDED.order_cutoff, horizon_days = EXCLUDED.horizon_days,
             updated_at = EXCLUDED.updated_at`,
          [
            salesPointId,
            s.enabled,
            s.windowStart,
            s.windowEnd,
            s.slotMinutes,
            s.orderCutoff,
            s.horizonDays,
            clock.now(),
          ],
        );
        await tx.query(`DELETE FROM takeaway_pickup_weekdays WHERE sales_point_id = $1`, [
          salesPointId,
        ]);
        for (const day of s.weekdays) {
          await tx.query(
            `INSERT INTO takeaway_pickup_weekdays (sales_point_id, iso_weekday) VALUES ($1, $2)`,
            [salesPointId, day],
          );
        }
        return one(salesPointId, tx);
      });
    },

    /** Erstatter retterne (kun kind = takeaway) i én transaktion (FR-025). */
    async putOfferings(salesPointId, productIds) {
      return db.withTransaction(async (tx) => {
        await one(salesPointId, tx);
        const { rows } = await tx.query(`SELECT id, kind FROM products WHERE id = ANY($1)`, [
          productIds,
        ]);
        const bad = productIds.filter((id) => rows.find((r) => r.id === id)?.kind !== 'takeaway');
        if (bad.length) {
          throw new ValidationError(
            'Kun takeaway-retter kan udleveres som takeaway.',
            bad.map((id) => ({
              field: `productIds.${id}`,
              message: 'Produktet er ikke en takeaway-ret.',
            })),
          );
        }
        await tx.query(`DELETE FROM takeaway_offerings WHERE sales_point_id = $1`, [salesPointId]);
        for (const id of productIds) {
          await tx.query(
            `INSERT INTO takeaway_offerings (sales_point_id, product_id) VALUES ($1, $2)`,
            [salesPointId, id],
          );
        }
        return one(salesPointId, tx);
      });
    },

    /** Lukker en dag (idempotent; noten opdateres) (FR-026). */
    async addClosedDate(salesPointId, date, note) {
      await one(salesPointId);
      await requireSettings(db, salesPointId);
      await db.query(
        `INSERT INTO takeaway_closed_dates (sales_point_id, closed_date, note) VALUES ($1, $2, $3)
         ON CONFLICT (sales_point_id, closed_date) DO UPDATE SET note = COALESCE(EXCLUDED.note, takeaway_closed_dates.note)`,
        [salesPointId, date, note ?? null],
      );
      return one(salesPointId);
    },

    async removeClosedDate(salesPointId, date) {
      await one(salesPointId);
      await db.query(
        `DELETE FROM takeaway_closed_dates WHERE sales_point_id = $1 AND closed_date = $2`,
        [salesPointId, date],
      );
      return one(salesPointId);
    },
  };
}
