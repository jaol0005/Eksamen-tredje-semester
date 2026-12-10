// Frokost: menu, køb og status (FR-002, FR-006–FR-012, FR-014). Modulet ejer lunch_purchases og
// bruger users, locations, catalog og payments gennem deres services (plan.md, "Moduler og grænser").
import { ConflictError, GoneError, NotFoundError } from '../../http/errors.js';
import { dailyTheme } from '../../lib/daily-theme.js';
import { danishWeekday, toDanishDate } from '../../lib/time.js';
import { toHub } from '../locations/location.service.js';

export const PURPOSE = 'lunch';

export const STATUS_LABEL = {
  pending: 'Afventer bekræftelse',
  confirmed: 'Betalt',
  declined: 'Afvist',
  cancelled: 'Annulleret',
  expired: 'Udløbet',
};

/** Dansk forklaring og næste skridt (FR-012, FR-025). */
function statusMessage(status, reason) {
  switch (status) {
    case 'pending':
      return 'Betalingen afventer bekræftelse. Vent et øjeblik, eller tjek igen.';
    case 'declined':
      return reason === 'amount_mismatch'
        ? 'Betalingen kunne ikke godkendes, fordi beløbet ikke stemte. Du er ikke trukket. Prøv igen, eller vælg en anden betalingsmetode.'
        : 'Betalingen blev afvist. Prøv igen, eller vælg en anden betalingsmetode.';
    case 'cancelled':
      return 'Betalingen blev annulleret, og du er ikke trukket. Start et nyt køb, hvis du vil have frokost.';
    case 'expired':
      return 'Betalingen udløb, før den blev gennemført, og du er ikke trukket. Start et nyt køb.';
    default:
      return null;
  }
}

const METHOD_LABEL = { card: 'Kort', mobilepay: 'MobilePay', apple_pay: 'Apple Pay' };

const PURCHASE_SELECT = `
  SELECT lp.id AS purchase_id, lp.product_id, p.id AS payment_id, p.user_id, p.status,
         p.status_reason, p.amount_ore, p.guest_type, p.method, p.channel, p.created_at,
         pc.confirmed_at, h.code AS hub_code, sp.name AS sales_point_name, pr.name AS product_name
    FROM lunch_purchases lp
    JOIN payments p ON p.id = lp.payment_id
    JOIN sales_points sp ON sp.id = p.sales_point_id
    JOIN hubs h ON h.id = sp.hub_id
    JOIN products pr ON pr.id = lp.product_id
    LEFT JOIN payment_confirmations pc ON pc.payment_id = p.id`;

/**
 * @param {{
 *   db: ReturnType<typeof import('../../db/index.js').createDb>,
 *   clock: { now(): Date },
 *   config: { DAILY_THEME_SECRET: string },
 *   locations: ReturnType<typeof import('../locations/location.service.js').createLocationService>,
 *   catalog: ReturnType<typeof import('../catalog/catalog.service.js').createCatalogService>,
 *   payments: ReturnType<typeof import('../payments/payment.service.js').createPaymentService>,
 *   gatewayRouter: ReturnType<typeof import('../../adapters/payment-gateway/GatewayRouter.js').createGatewayRouter>,
 * }} deps
 */
export function createLunchService({
  db,
  clock,
  config,
  locations,
  catalog,
  payments,
  gatewayRouter,
}) {
  /** Kontraktens Purchase. canShowReceipt: bekræftet i dag (dansk tid, FR-021). */
  function toPurchase(row) {
    const today = toDanishDate(clock.now());
    const serviceDate = row.confirmed_at ? toDanishDate(row.confirmed_at) : null;
    return {
      purchaseId: row.purchase_id,
      paymentId: row.payment_id,
      hub: row.hub_code,
      salesPoint: row.sales_point_name,
      productName: row.product_name,
      amountOre: row.amount_ore,
      guestType: row.guest_type,
      method: row.method,
      channel: row.channel,
      status: row.status,
      statusLabel: STATUS_LABEL[row.status],
      message: statusMessage(row.status, row.status_reason),
      isTest: true,
      createdAt: row.created_at.toISOString(),
      confirmedAt: row.confirmed_at ? row.confirmed_at.toISOString() : null,
      serviceDate,
      canShowReceipt: row.status === 'confirmed' && serviceDate === today,
    };
  }

  async function findRow(where, params) {
    const { rows } = await db.query(`${PURCHASE_SELECT} WHERE ${where}`, params);
    return rows[0] ?? null;
  }

  /** Købet, hvis brugeren ejer det; ellers 404 (FR-003). */
  async function ownedRow(user, purchaseId) {
    const row = await findRow('lp.id = $1', [purchaseId]);
    if (!row || row.user_id !== user.id) {
      throw new NotFoundError('Købet findes ikke. Se dine køb under "Mine køb".');
    }
    return row;
  }

  // Formålets handler: frokost har ingen ekstra data at opdatere ved bekræftelsen; status og
  // betalingsdag står på payments og payment_confirmations.
  payments.registerPurposeHandler(PURPOSE, {
    async onConfirmed() {},
    async checkoutInfo(paymentId) {
      const { rows } = await db.query(`SELECT id FROM lunch_purchases WHERE payment_id = $1`, [
        paymentId,
      ]);
      if (!rows[0]) throw new NotFoundError('Købet findes ikke.');
      const purchaseId = rows[0].id;
      return {
        recordId: purchaseId,
        pagePath: `/pay/${purchaseId}`,
        returnPath: `/lunch/return?purchaseId=${purchaseId}`,
        description: 'Frokost',
      };
    },
  });

  function paymentMethods() {
    return ['card', 'mobilepay', 'apple_pay'].map((method) => {
      const channel = gatewayRouter.channelFor(method);
      const label =
        channel === 'simulated' ? `${METHOD_LABEL[method]} (simuleret)` : METHOD_LABEL[method];
      return { method, label, channel };
    });
  }

  async function startedFromRow(row, ctx) {
    const checkout = await payments.openCheckout(row.payment_id, ctx);
    return {
      purchaseId: row.purchase_id,
      paymentId: row.payment_id,
      amountOre: row.amount_ore,
      method: row.method,
      channel: row.channel,
      checkout,
    };
  }

  return {
    toPurchase,

    /** Trin 1: standard-HUB'ens (eller hubId's) salgssteder med Frokost og serverens pris. */
    async getMenu(user, hubId) {
      const id = hubId ?? user.default_hub_id;
      if (!id) {
        throw new NotFoundError(
          'Du har ingen standard-HUB. Vælg en standard-HUB under din profil.',
        );
      }
      const hub = await locations.getActiveHub(id);
      if (!hub) throw new NotFoundError("HUB'en findes ikke eller er lukket. Vælg en anden HUB.");
      const salesPoints = await locations.listActiveSalesPoints(hub.id);
      const items = await catalog.listProductsWithPrice(user.confirmed_guest_type, {
        kind: 'lunch',
      });
      return {
        hub: toHub(hub),
        guestType: user.confirmed_guest_type,
        salesPoints: salesPoints.map((salesPoint) => ({ salesPoint, items })),
        paymentMethods: paymentMethods(),
      };
    },

    /**
     * Trin 2: opretter køb og betaling i én transaktion med låst pris og gæstetype (FR-008) og
     * åbner checkout efter commit. Samme Idempotency-Key giver det samme køb (200).
     * @returns {Promise<{ created: boolean, started: object }>}
     */
    async createPurchase(user, { salesPointId, productId, method }, idempotencyKey, ctx = {}) {
      const existing = await findRow('p.user_id = $1 AND p.idempotency_key = $2', [
        user.id,
        idempotencyKey,
      ]);
      if (existing) return { created: false, started: await startedFromRow(existing, ctx) };

      await assertNoPendingLunch(db, user.id);
      const salesPoint = await locations.getActiveSalesPoint(salesPointId);
      const product = await catalog.getActiveProduct(productId, 'lunch');
      const guestType = user.confirmed_guest_type;

      let purchaseId;
      try {
        purchaseId = await db.withTransaction(async (tx) => {
          // Én frokostbetaling ad gangen pr. gæst, også ved samtidige tryk (FR-014, plan2.md K4).
          await tx.query(`SELECT pg_advisory_xact_lock(hashtext('lunch:' || $1::text))`, [user.id]);
          await assertNoPendingLunch(tx, user.id);
          const amountOre = await catalog.priceFor(product.id, guestType, clock.now(), tx);
          if (!amountOre) {
            throw new ConflictError(
              'INACTIVE',
              'Frokosten har ingen pris lige nu. Prøv igen senere.',
            );
          }
          const { paymentId } = await payments.start(tx, {
            userId: user.id,
            salesPointId: salesPoint.id,
            purpose: PURPOSE,
            guestType,
            method,
            amountOre,
            idempotencyKey,
          });
          const { rows } = await tx.query(
            `INSERT INTO lunch_purchases (payment_id, product_id) VALUES ($1, $2) RETURNING id`,
            [paymentId, product.id],
          );
          return rows[0].id;
        });
      } catch (err) {
        // Samme nøgle sendt to gange samtidigt: det andet kald får det første køb.
        if (err.code === '23505' && String(err.constraint).includes('idempotency')) {
          const row = await findRow('p.user_id = $1 AND p.idempotency_key = $2', [
            user.id,
            idempotencyKey,
          ]);
          if (row) return { created: false, started: await startedFromRow(row, ctx) };
        }
        throw err;
      }

      const row = await findRow('lp.id = $1', [purchaseId]);
      return { created: true, started: await startedFromRow(row, ctx) };
    },

    async getPurchase(user, purchaseId) {
      return toPurchase(await ownedRow(user, purchaseId));
    },

    /**
     * Betalingsskærmens data med dagens udtryk (FR-018–FR-021, US2 scenarie 4). Kun for en
     * bekræftet betaling, hvis bekræftelse er fra i dag dansk tid (til og med 23.59.59).
     */
    async getReceipt(user, purchaseId) {
      const row = await ownedRow(user, purchaseId);
      if (row.status !== 'confirmed' || !row.confirmed_at) {
        throw new ConflictError(
          'NOT_CONFIRMED',
          'Betalingen er ikke bekræftet, så betalingsskærmen kan ikke vises. Se status under "Mine køb".',
        );
      }
      const serviceDate = toDanishDate(row.confirmed_at);
      if (serviceDate !== toDanishDate(clock.now())) {
        throw new GoneError(
          'RECEIPT_EXPIRED',
          'Betalingen gælder ikke længere. Betalingsskærmen kan kun vises samme dag, som du betalte.',
        );
      }
      return {
        purchaseId: row.purchase_id,
        label: 'Testbetaling',
        isTest: true,
        channel: row.channel,
        channelLabel: row.channel === 'simulated' ? 'Simuleret' : null,
        serviceDate,
        weekday: danishWeekday(serviceDate),
        hub: row.hub_code,
        salesPoint: row.sales_point_name,
        productName: row.product_name,
        paidAt: row.confirmed_at.toISOString(),
        theme: dailyTheme(serviceDate, config.DAILY_THEME_SECRET),
      };
    },

    async listMine(user, limit = 30) {
      const { rows } = await db.query(
        `${PURCHASE_SELECT} WHERE p.user_id = $1 ORDER BY p.created_at DESC, lp.id LIMIT $2`,
        [user.id, limit],
      );
      return rows.map(toPurchase);
    },

    /** Trin 3: data til betalingssiden, også når siden genindlæses (409, hvis afgjort). */
    async getCheckout(user, purchaseId, ctx = {}) {
      const row = await ownedRow(user, purchaseId);
      return payments.openCheckout(row.payment_id, ctx);
    },

    /** Klienten kan kun bede om en verificering; status kommer fra gatewayen (C2). */
    async verifyPurchase(user, purchaseId, via = 'return', ctx = {}) {
      const row = await ownedRow(user, purchaseId);
      await payments.verify(row.payment_id, via, ctx);
      return toPurchase(await ownedRow(user, purchaseId));
    },

    async cancelPurchase(user, purchaseId, ctx = {}) {
      const row = await ownedRow(user, purchaseId);
      await payments.cancel(row.payment_id, 'guest_cancelled', ctx);
      return toPurchase(await ownedRow(user, purchaseId));
    },
  };
}

/** 409 PAYMENT_PENDING, hvis gæsten har en anden afventende frokostbetaling. */
async function assertNoPendingLunch(q, userId) {
  const { rows } = await q.query(
    `SELECT lp.id FROM payments p JOIN lunch_purchases lp ON lp.payment_id = p.id
      WHERE p.user_id = $1 AND p.purpose = 'lunch' AND p.status = 'pending'
      ORDER BY p.created_at DESC LIMIT 1`,
    [userId],
  );
  if (rows[0]) {
    throw new ConflictError(
      'PAYMENT_PENDING',
      'Du har allerede en frokostbetaling, der afventer. Fortsæt betalingen, eller annullér den.',
      { pendingPurchaseId: rows[0].id },
    );
  }
}
