// Gæstens takeaway: afhentningsvalg, menu, bestilling og status (FR-001–FR-017, C2, C5, C7, C9,
// research R2, R3, R5, R14). Modulet ejer takeaways tabeller og bruger users, locations, catalog og
// payments gennem deres services (plan2.md, "Moduler og grænser").
import { AppError, ConflictError, NotFoundError } from '../../http/errors.js';
import { danishTimeHHMM, toDanishDate } from '../../lib/time.js';
import { toHub, toSalesPoint } from '../locations/location.service.js';
import { createTakeawayPurposeHandler } from './purpose-handler.js';
import { MAX_QUANTITY } from './schemas.js';
import { listPickupDays, isSelectable } from './slots.js';
import { STATUS_LABEL, deriveStatus, formatOrderNumber, statusMessage } from './status.js';

export const PURPOSE = 'takeaway';

const METHOD_LABEL = { card: 'Kort', mobilepay: 'MobilePay', apple_pay: 'Apple Pay' };

export class UnprocessableError extends AppError {
  constructor(code, message, details) {
    super(422, code, message, { details });
  }
}

const slotUnavailable = () =>
  new UnprocessableError(
    'SLOT_UNAVAILABLE',
    'Tidspunktet kan ikke længere vælges. Vælg et af de ledige tidspunkter.',
  );

const timeText = (t) => String(t).slice(0, 5);

/** Opsætningsrækken som slots.js forventer den. */
export function toSettings(row) {
  return {
    enabled: row.enabled,
    windowStart: timeText(row.window_start),
    windowEnd: timeText(row.window_end),
    slotMinutes: Number(row.slot_minutes),
    orderCutoff: timeText(row.order_cutoff),
    horizonDays: Number(row.horizon_days),
  };
}

const ORDER_SELECT = `
  SELECT o.id AS order_id, o.payment_id, o.sales_point_id, o.pickup_at,
         o.pickup_date::text AS pickup_date, o.order_number, o.fulfilment_status, o.created_at,
         p.user_id, p.status AS payment_status, p.status_reason, p.amount_ore, p.guest_type,
         p.method, p.channel, pc.confirmed_at, h.code AS hub_code, sp.name AS sales_point_name,
         (SELECT c.changed_at FROM takeaway_status_changes c
           WHERE c.order_id = o.id AND c.to_status = 'collected' AND c.undone_at IS NULL
           ORDER BY c.changed_at DESC LIMIT 1) AS collected_at
    FROM takeaway_orders o
    JOIN payments p ON p.id = o.payment_id
    JOIN sales_points sp ON sp.id = o.sales_point_id
    JOIN hubs h ON h.id = sp.hub_id
    LEFT JOIN payment_confirmations pc ON pc.payment_id = p.id`;

/**
 * @param {{
 *   db: ReturnType<typeof import('../../db/index.js').createDb>,
 *   clock: { now(): Date },
 *   logger?: import('pino').Logger,
 *   catalog: ReturnType<typeof import('../catalog/catalog.service.js').createCatalogService>,
 *   payments: ReturnType<typeof import('../payments/payment.service.js').createPaymentService>,
 *   gatewayRouter: ReturnType<typeof import('../../adapters/payment-gateway/GatewayRouter.js').createGatewayRouter>,
 * }} deps
 */
export function createTakeawayService({ db, clock, logger, catalog, payments, gatewayRouter }) {
  payments.registerPurposeHandler(PURPOSE, createTakeawayPurposeHandler({ db, clock, logger }));

  // --- Læsning af opsætning ---

  /** Salgssteder med takeaway slået til, aktive og i en aktiv HUB, med ugedage og lukkedage. */
  async function enabledSalesPoints(q = db, salesPointId = null) {
    const { rows } = await q.query(
      `SELECT s.*, sp.id AS sp_id, sp.hub_id, sp.name AS sp_name, sp.active AS sp_active,
              h.code AS hub_code, h.name AS hub_name, h.active AS hub_active,
              COALESCE((SELECT array_agg(w.iso_weekday ORDER BY w.iso_weekday)
                          FROM takeaway_pickup_weekdays w WHERE w.sales_point_id = s.sales_point_id), '{}') AS weekdays,
              COALESCE((SELECT array_agg(c.closed_date::text)
                          FROM takeaway_closed_dates c WHERE c.sales_point_id = s.sales_point_id), '{}') AS closed
         FROM takeaway_pickup_settings s
         JOIN sales_points sp ON sp.id = s.sales_point_id
         JOIN hubs h ON h.id = sp.hub_id
        WHERE s.enabled AND sp.active AND h.active AND ($1::uuid IS NULL OR s.sales_point_id = $1)
        ORDER BY h.code, sp.name`,
      [salesPointId],
    );
    return rows.map((r) => ({
      salesPoint: toSalesPoint({
        id: r.sp_id,
        hub_id: r.hub_id,
        hub_code: r.hub_code,
        name: r.sp_name,
        active: r.sp_active,
      }),
      hub: toHub({ id: r.hub_id, code: r.hub_code, name: r.hub_name, active: r.hub_active }),
      settings: toSettings(r),
      weekdays: r.weekdays.map(Number),
      closed: r.closed,
    }));
  }

  const daysFor = (sp, now = clock.now()) =>
    listPickupDays(sp.settings, sp.weekdays, sp.closed, now);

  // --- Bestillingens visning ---

  async function linesFor(orderIds) {
    if (orderIds.length === 0) return new Map();
    const { rows } = await db.query(
      `SELECT l.order_id, l.product_id, pr.name AS product_name, l.quantity, l.unit_price_ore
         FROM takeaway_order_lines l JOIN products pr ON pr.id = l.product_id
        WHERE l.order_id = ANY($1) ORDER BY pr.name`,
      [orderIds],
    );
    const map = new Map();
    for (const r of rows) {
      if (!map.has(r.order_id)) map.set(r.order_id, []);
      map.get(r.order_id).push({
        productId: r.product_id,
        productName: r.product_name,
        quantity: r.quantity,
        unitPriceOre: r.unit_price_ore,
        amountOre: r.quantity * r.unit_price_ore,
      });
    }
    return map;
  }

  /** Kontraktens TakeawayOrder. */
  function toOrder(row, lines) {
    const status = deriveStatus(row.payment_status, row.fulfilment_status);
    return {
      orderId: row.order_id,
      paymentId: row.payment_id,
      orderNumber: formatOrderNumber(row.order_number),
      hub: row.hub_code,
      salesPoint: row.sales_point_name,
      pickupAt: row.pickup_at.toISOString(),
      pickupDate: row.pickup_date,
      pickupTimeLocal: danishTimeHHMM(row.pickup_at),
      lines: lines ?? [],
      amountOre: row.amount_ore,
      guestType: row.guest_type,
      method: row.method,
      channel: row.channel,
      channelLabel: row.channel === 'simulated' ? 'Simuleret' : null,
      paymentStatus: row.payment_status,
      status,
      statusLabel: STATUS_LABEL[status],
      message: statusMessage(status, row.payment_status, row.status_reason),
      isTest: true,
      label: 'Testbetaling',
      createdAt: row.created_at.toISOString(),
      confirmedAt: row.confirmed_at ? row.confirmed_at.toISOString() : null,
      collectedAt:
        row.fulfilment_status === 'collected' && row.collected_at
          ? row.collected_at.toISOString()
          : null,
      canShowConfirmation: row.fulfilment_status != null,
    };
  }

  async function ordersFrom(rows) {
    const lines = await linesFor(rows.map((r) => r.order_id));
    return rows.map((r) => toOrder(r, lines.get(r.order_id)));
  }

  async function findRow(where, params) {
    const { rows } = await db.query(`${ORDER_SELECT} WHERE ${where}`, params);
    return rows[0] ?? null;
  }

  /** Bestillingen, hvis brugeren ejer den; ellers 404 (FR-032). */
  async function ownedRow(user, orderId) {
    const row = await findRow('o.id = $1', [orderId]);
    if (!row || row.user_id !== user.id) {
      throw new NotFoundError(
        'Bestillingen findes ikke. Se dine bestillinger under "Mine bestillinger".',
      );
    }
    return row;
  }

  async function startedFrom(row, ctx) {
    const checkout = await payments.openCheckout(row.payment_id, ctx);
    return {
      orderId: row.order_id,
      paymentId: row.payment_id,
      amountOre: row.amount_ore,
      method: row.method,
      channel: row.channel,
      checkout,
    };
  }

  function paymentMethods() {
    return ['card', 'mobilepay', 'apple_pay'].map((method) => {
      const channel = gatewayRouter.channelFor(method);
      const label =
        channel === 'simulated' ? `${METHOD_LABEL[method]} (simuleret)` : METHOD_LABEL[method];
      return { method, label, channel };
    });
  }

  /** Retter, salgsstedet udleverer, med pris for gæstetypen og udsolgt-markering for dagen. */
  async function menuItems(salesPointId, guestType, date) {
    const now = clock.now();
    const { rows } = await db.query(
      `SELECT pr.id, pr.name, pr.description, price.amount_ore,
              EXISTS (SELECT 1 FROM takeaway_sold_out so
                       WHERE so.sales_point_id = o.sales_point_id AND so.product_id = pr.id
                         AND so.sold_out_date = $4) AS sold_out
         FROM takeaway_offerings o
         JOIN products pr ON pr.id = o.product_id AND pr.active AND pr.kind = 'takeaway'
         JOIN prices price ON price.product_id = pr.id AND price.guest_type = $2
                          AND price.valid_from <= $3 AND (price.valid_to IS NULL OR price.valid_to > $3)
        WHERE o.sales_point_id = $1
        ORDER BY pr.name`,
      [salesPointId, guestType, now, date],
    );
    return rows.map((r) => ({
      productId: r.id,
      name: r.name,
      ...(r.description ? { description: r.description } : {}),
      priceOre: r.amount_ore,
      available: !r.sold_out,
      unavailableReason: r.sold_out ? 'sold_out' : null,
    }));
  }

  /** 409 PAYMENT_PENDING, hvis gæsten har en anden afventende takeaway-betaling (R3, K4). */
  async function assertNoPendingTakeaway(q, userId) {
    const { rows } = await q.query(
      `SELECT o.id FROM payments p JOIN takeaway_orders o ON o.payment_id = p.id
        WHERE p.user_id = $1 AND p.purpose = 'takeaway' AND p.status = 'pending'
        ORDER BY p.created_at DESC LIMIT 1`,
      [userId],
    );
    if (rows[0]) {
      throw new ConflictError(
        'PAYMENT_PENDING',
        'Du har allerede en takeaway-betaling, der afventer. Fortsæt betalingen, eller annullér den.',
        { pendingOrderId: rows[0].id },
      );
    }
  }

  /** Tjekker retterne (R14). Giver linjerne med låst pris eller kaster 422 ITEM_UNAVAILABLE. */
  async function priceLines(q, salesPointId, pickupDate, guestType, lines) {
    const ids = lines.map((l) => l.productId);
    const { rows } = await q.query(
      `SELECT pr.id, pr.name, pr.active, pr.kind,
              EXISTS (SELECT 1 FROM takeaway_offerings o
                       WHERE o.sales_point_id = $2 AND o.product_id = pr.id) AS offered,
              EXISTS (SELECT 1 FROM takeaway_sold_out so
                       WHERE so.sales_point_id = $2 AND so.product_id = pr.id
                         AND so.sold_out_date = $3) AS sold_out
         FROM products pr WHERE pr.id = ANY($1)`,
      [ids, salesPointId, pickupDate],
    );
    const byId = new Map(rows.map((r) => [r.id, r]));
    const details = [];
    const priced = [];
    for (const line of lines) {
      const p = byId.get(line.productId);
      const name = p?.name ?? 'Retten';
      let reason = null;
      if (!p || p.kind !== 'takeaway') reason = 'findes ikke som takeaway-ret';
      else if (!p.active) reason = 'kan ikke bestilles lige nu';
      else if (!p.offered) reason = 'udleveres ikke på det valgte salgssted';
      else if (p.sold_out) reason = 'er udsolgt den valgte dag';
      let unitPriceOre = null;
      if (!reason) {
        unitPriceOre = await catalog.priceFor(line.productId, guestType, clock.now(), q);
        if (!unitPriceOre) reason = 'har ingen pris lige nu';
      }
      if (reason) details.push({ field: line.productId, message: `${name} ${reason}.` });
      else priced.push({ ...line, unitPriceOre });
    }
    if (details.length) {
      throw new UnprocessableError(
        'ITEM_UNAVAILABLE',
        'Nogle af retterne kan ikke bestilles. Fjern dem fra kurven, eller vælg et andet sted eller en anden dag.',
        details,
      );
    }
    return priced;
  }

  return {
    toOrder,
    enabledSalesPoints,

    /** Salgssteder, dage og tidspunkter (FR-005, FR-006). Standard-HUB'en (eller hubId) først. */
    async getPickupOptions(user, hubId) {
      const preferred = hubId ?? user.default_hub_id;
      const now = clock.now();
      const groups = new Map();
      for (const sp of await enabledSalesPoints()) {
        if (!groups.has(sp.hub.id)) groups.set(sp.hub.id, { hub: sp.hub, salesPoints: [] });
        groups.get(sp.hub.id).salesPoints.push({
          salesPoint: sp.salesPoint,
          days: daysFor(sp, now).map((d) => ({
            date: d.date,
            weekday: d.weekday,
            cutoffAt: d.cutoffAt.toISOString(),
            slots: d.slots.map((s) => ({
              pickupAt: s.pickupAt.toISOString(),
              timeLocal: s.timeLocal,
            })),
          })),
        });
      }
      const hubs = [...groups.values()].sort(
        (a, b) =>
          (b.hub.id === preferred) - (a.hub.id === preferred) ||
          a.hub.code.localeCompare(b.hub.code),
      );
      let preselected = null;
      for (const h of hubs) {
        const sp = h.salesPoints.find((s) => s.days.length > 0);
        if (sp) {
          preselected = {
            salesPointId: sp.salesPoint.id,
            pickupDate: sp.days[0].date,
            pickupAt: sp.days[0].slots[0].pickupAt,
          };
          break;
        }
      }
      return { hubs, preselected };
    },

    /** Menuen for et salgssted og en dag (FR-003, FR-007, FR-009). */
    async getMenu(user, salesPointId, pickupDate) {
      let spId = salesPointId;
      let date = pickupDate;
      if (!spId) {
        const options = await this.getPickupOptions(user);
        spId = options.preselected?.salesPointId ?? options.hubs[0]?.salesPoints[0]?.salesPoint.id;
        date ??= options.preselected?.pickupDate;
      }
      const sp = spId ? (await enabledSalesPoints(db, spId))[0] : null;
      if (!sp) {
        throw new NotFoundError('Salgsstedet udleverer ikke takeaway. Vælg et andet salgssted.');
      }
      date ??= daysFor(sp)[0]?.date ?? toDanishDate(clock.now());
      return {
        salesPoint: sp.salesPoint,
        pickupDate: date,
        guestType: user.confirmed_guest_type,
        items: await menuItems(sp.salesPoint.id, user.confirmed_guest_type, date),
        paymentMethods: paymentMethods(),
        maxQuantity: MAX_QUANTITY,
      };
    },

    /**
     * Opretter bestilling og betaling i én transaktion med låste priser og gæstetype (R2) og
     * åbner checkout efter commit. Samme Idempotency-Key giver den samme bestilling (200).
     */
    async createOrder(user, body, idempotencyKey, ctx = {}) {
      const byKey = () =>
        findRow(`p.user_id = $1 AND p.idempotency_key = $2 AND p.purpose = 'takeaway'`, [
          user.id,
          idempotencyKey,
        ]);
      const existing = await byKey();
      if (existing) return { created: false, started: await startedFrom(existing, ctx) };

      await assertNoPendingTakeaway(db, user.id);
      const sp = (await enabledSalesPoints(db, body.salesPointId))[0];
      const now = clock.now();
      if (!sp || !isSelectable(sp.settings, sp.weekdays, sp.closed, body.pickupAt, now)) {
        throw slotUnavailable();
      }
      const pickupAt = new Date(body.pickupAt);
      const pickupDate = toDanishDate(pickupAt);
      const guestType = user.confirmed_guest_type;

      let orderId;
      try {
        orderId = await db.withTransaction(async (tx) => {
          await tx.query(`SELECT pg_advisory_xact_lock(hashtext('takeaway:' || $1::text))`, [
            user.id,
          ]);
          await assertNoPendingTakeaway(tx, user.id);
          const lines = await priceLines(tx, sp.salesPoint.id, pickupDate, guestType, body.lines);
          const amountOre = lines.reduce((sum, l) => sum + l.quantity * l.unitPriceOre, 0);
          const { paymentId } = await payments.start(tx, {
            userId: user.id,
            salesPointId: sp.salesPoint.id,
            purpose: PURPOSE,
            guestType,
            method: body.method,
            amountOre,
            idempotencyKey,
          });
          const { rows } = await tx.query(
            `INSERT INTO takeaway_orders (payment_id, sales_point_id, pickup_at, created_at)
             VALUES ($1, $2, $3, $4) RETURNING id`,
            [paymentId, sp.salesPoint.id, pickupAt, now],
          );
          for (const l of lines) {
            await tx.query(
              `INSERT INTO takeaway_order_lines (order_id, product_id, quantity, unit_price_ore)
               VALUES ($1, $2, $3, $4)`,
              [rows[0].id, l.productId, l.quantity, l.unitPriceOre],
            );
          }
          return rows[0].id;
        });
      } catch (err) {
        // Samme nøgle sendt to gange samtidigt: det andet kald får den første bestilling.
        if (err.code === '23505' && String(err.constraint).includes('idempotency')) {
          const row = await byKey();
          if (row) return { created: false, started: await startedFrom(row, ctx) };
        }
        throw err;
      }

      const row = await findRow('o.id = $1', [orderId]);
      try {
        return { created: true, started: await startedFrom(row, ctx) };
      } catch (err) {
        logger?.error(
          { err, requestId: ctx.requestId, paymentId: row.payment_id, orderId },
          'Takeaway-betalingen kunne ikke startes hos gatewayen',
        );
        throw err;
      }
    },

    async getOrder(user, orderId) {
      return (await ordersFrom([await ownedRow(user, orderId)]))[0];
    },

    /** Kommende bestillinger først (tidligste afhentning øverst), derefter tidligere (FR-017). */
    async listMine(user, limit = 30) {
      const { rows } = await db.query(
        `${ORDER_SELECT}
          WHERE p.user_id = $1
          ORDER BY (o.pickup_at < $2), CASE WHEN o.pickup_at >= $2 THEN o.pickup_at END ASC,
                   o.pickup_at DESC, o.id
          LIMIT $3`,
        [user.id, clock.now(), limit],
      );
      return ordersFrom(rows);
    },

    /** Klienten kan kun bede om en verificering; status kommer fra gatewayen (C2). */
    async verifyOrder(user, orderId, via = 'return', ctx = {}) {
      const row = await ownedRow(user, orderId);
      try {
        await payments.verify(row.payment_id, via, ctx);
      } catch (err) {
        logger?.error(
          { err, requestId: ctx.requestId, paymentId: row.payment_id, orderId },
          'Verificering af takeaway-betaling fejlede',
        );
        throw err;
      }
      return this.getOrder(user, orderId);
    },

    async getCheckout(user, orderId, ctx = {}) {
      const row = await ownedRow(user, orderId);
      return payments.openCheckout(row.payment_id, ctx);
    },

    async cancelOrder(user, orderId, ctx = {}) {
      const row = await ownedRow(user, orderId);
      await payments.cancel(row.payment_id, 'guest_cancelled', ctx);
      return this.getOrder(user, orderId);
    },
  };
}
