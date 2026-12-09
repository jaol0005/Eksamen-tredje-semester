// PaymentService: den eneste vej til en bekræftet betaling (C2, FR-011–FR-016, R4, R5).
//
// - start(tx, …)      opretter betalingen i kalderens transaktion og kalder ikke gatewayen.
// - openCheckout(id)  kaldes efter commit: checkoutInfo fra formålets handler + createPayment.
// - verify(id, via)   henter status hos gatewayen, tjekker reference og beløb, trækker beløbet og
//                     bekræfter (payment_confirmations + confirmed + onConfirmed) i én transaktion.
// - cancel / expire   afslutter en afventende betaling; viser gatewayen, at beløbet er trukket,
//                     bekræftes den i stedet.
//
// Alle overgange sker med UPDATE … WHERE id = $1 AND status = 'pending', og rækken er låst med
// FOR UPDATE, så gentagne og samtidige kald giver præcis én bekræftelse (FR-013).
import {
  AppError,
  ConflictError,
  GatewayError,
  GatewayTimeoutError,
  NotFoundError,
} from '../../http/errors.js';
import { createPurposeHandlers } from './purpose-handlers.js';

export const TEST_BANNER = 'TESTMILJØ – ingen rigtige penge';
export const CHANNEL_BANNERS = { nets_test: 'Nets testmiljø', simulated: 'Simuleret' };

/** Kører et gatewaykald med timeout. Andre fejl end vores egne bliver til GatewayError. */
async function withTimeout(promiseFactory, timeoutMs) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new GatewayTimeoutError()), timeoutMs);
  });
  try {
    return await Promise.race([promiseFactory(), timeout]);
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new GatewayError(undefined, { cause: err });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @param {{
 *   db: ReturnType<typeof import('../../db/index.js').createDb>,
 *   router: ReturnType<typeof import('../../adapters/payment-gateway/GatewayRouter.js').createGatewayRouter>,
 *   clock: { now(): Date },
 *   logger: import('pino').Logger,
 *   config: { NETS_TIMEOUT_MS: number, PUBLIC_WEB_URL: string },
 * }} deps
 */
export function createPaymentService({ db, router, clock, logger, config }) {
  const handlers = createPurposeHandlers();
  const gatewayCall = (fn) => withTimeout(fn, config.NETS_TIMEOUT_MS);
  const webUrl = (path) => new URL(path, config.PUBLIC_WEB_URL).toString();

  async function loadForUpdate(tx, paymentId) {
    const { rows } = await tx.query(`SELECT * FROM payments WHERE id = $1 FOR UPDATE`, [paymentId]);
    if (!rows[0]) throw new NotFoundError('Betalingen findes ikke.');
    return rows[0];
  }

  async function getPayment(paymentId) {
    const { rows } = await db.query(`SELECT * FROM payments WHERE id = $1`, [paymentId]);
    return rows[0] ?? null;
  }

  /** Afslutter en afventende betaling uden bekræftelse. */
  async function settle(tx, payment, status, reason) {
    const { rows } = await tx.query(
      `UPDATE payments SET status = $2, status_reason = $3, settled_at = $4
        WHERE id = $1 AND status = 'pending'
        RETURNING *`,
      [payment.id, status, reason, clock.now()],
    );
    return rows[0] ?? payment;
  }

  /** Bekræfter: payment_confirmations + confirmed + formålets handler i samme transaktion. */
  async function confirm(tx, payment, verifiedAmountOre, via) {
    const now = clock.now();
    await tx.query(
      `INSERT INTO payment_confirmations
         (payment_id, gateway_payment_id, verified_amount_ore, verified_via, confirmed_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [payment.id, payment.gateway_payment_id, verifiedAmountOre, via, now],
    );
    const { rows } = await tx.query(
      `UPDATE payments SET status = 'confirmed', status_reason = NULL, settled_at = $2
        WHERE id = $1 AND status = 'pending'
        RETURNING *`,
      [payment.id, now],
    );
    const confirmed = rows[0];
    await handlers.get(confirmed.purpose).onConfirmed(tx, confirmed);
    return confirmed;
  }

  function critical(payment, message, ctx, extra = {}) {
    logger.error({ paymentId: payment.id, requestId: ctx.requestId ?? null, ...extra }, message);
  }

  /**
   * Fælles logik for en låst, afventende betaling med et gateway-id: hent status hos
   * gatewayen og afgør betalingen. Returnerer den opdaterede række, eller null, hvis
   * gatewayen ikke svarede (betalingen afventer stadig).
   * @param {'verify' | 'cancel' | 'expire'} mode
   */
  async function resolveWithGateway(tx, payment, via, ctx, mode = 'verify') {
    const gateway = router.byChannel(payment.channel);
    let status;
    try {
      status = await gatewayCall(() => gateway.getPayment(payment.gateway_payment_id));
    } catch (err) {
      logger.warn(
        { err, paymentId: payment.id, requestId: ctx.requestId ?? null },
        'Gatewayen svarede ikke ved statusopslag; betalingen afventer',
      );
      if (mode === 'verify') return null;
      throw err;
    }

    const amount = payment.amount_ore;
    const amountMismatch =
      (status.reservedOre > 0 && status.reservedOre !== amount) ||
      (status.chargedOre > 0 && status.chargedOre !== amount);
    if (status.reference !== payment.id || amountMismatch) {
      critical(payment, 'Reference eller beløb hos gatewayen stemmer ikke med betalingen', ctx, {
        gatewayReference: status.reference,
        expectedAmountOre: amount,
        reservedOre: status.reservedOre,
        chargedOre: status.chargedOre,
      });
      try {
        await gatewayCall(() => gateway.cancel(payment.gateway_payment_id));
      } catch (err) {
        critical(payment, 'Annullering hos gatewayen fejlede efter forkert beløb', ctx, { err });
      }
      return settle(tx, payment, 'declined', 'amount_mismatch');
    }

    switch (status.outcome) {
      case 'charged':
        if (mode === 'expire') {
          critical(payment, 'Sen bekræftelse af en betaling, der skulle udløbe', ctx);
        }
        return confirm(tx, payment, status.chargedOre, via);

      case 'reserved_only': {
        if (mode !== 'verify') return null; // cancel/expire annullerer reservationen
        let charged;
        try {
          charged = await gatewayCall(() =>
            gateway.charge(payment.gateway_payment_id, amount, payment.id),
          );
        } catch (err) {
          logger.warn(
            { err, paymentId: payment.id, requestId: ctx.requestId ?? null },
            'Beløbet kunne ikke trækkes; betalingen afventer',
          );
          return payment;
        }
        if (charged.chargedOre !== amount) {
          critical(payment, 'Gatewayen trak et andet beløb end betalingens', ctx, {
            chargedOre: charged.chargedOre,
          });
          return settle(tx, payment, 'declined', 'amount_mismatch');
        }
        return confirm(tx, payment, charged.chargedOre, via);
      }

      case 'declined':
        return settle(tx, payment, 'declined', 'gateway_declined');

      case 'cancelled':
        return settle(tx, payment, 'cancelled', 'gateway_cancelled');

      default:
        // created: gæsten har ikke gennemført betalingen endnu
        return mode === 'verify' ? payment : null;
    }
  }

  return {
    /** @param {string} purpose @param {import('./purpose-handlers.js').PurposeHandler} handler */
    registerPurposeHandler(purpose, handler) {
      handlers.register(purpose, handler);
    },

    getPayment,

    /**
     * Opretter en afventende betaling i kalderens transaktion. Kalder ikke gatewayen.
     * @returns {Promise<{ paymentId: string, channel: 'nets_test' | 'simulated' }>}
     */
    async start(
      tx,
      { userId, salesPointId, purpose, guestType, method, amountOre, idempotencyKey },
    ) {
      const channel = router.channelFor(method);
      const { rows } = await tx.query(
        `INSERT INTO payments (user_id, sales_point_id, purpose, guest_type, method, channel,
                               amount_ore, idempotency_key, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [
          userId,
          salesPointId,
          purpose,
          guestType,
          method,
          channel,
          amountOre,
          idempotencyKey,
          clock.now(),
        ],
      );
      return { paymentId: rows[0].id, channel };
    },

    /**
     * Formålets post og sider for en betaling (handlerens checkoutInfo med fulde adresser).
     * Bruges af den simulerede skærm, så den virker for alle formål (plan2.md K2).
     */
    async checkoutLinks(payment) {
      const info = await handlers.get(payment.purpose).checkoutInfo(payment.id);
      return {
        recordId: info.recordId,
        pageUrl: webUrl(info.pagePath),
        returnUrl: webUrl(info.returnPath),
        description: info.description,
      };
    },

    /**
     * Data til betalingssiden (kontraktens Checkout). Opretter betalingen hos gatewayen første
     * gang; ved genindlæsning beskrives den eksisterende. Timeout → 504, og betalingen afventer.
     */
    async openCheckout(paymentId, ctx = {}) {
      let payment = await getPayment(paymentId);
      if (!payment) throw new NotFoundError('Betalingen findes ikke.');
      if (payment.status !== 'pending') {
        throw new ConflictError(
          'ALREADY_SETTLED',
          'Betalingen er allerede afgjort. Se status under "Mine køb".',
        );
      }
      const info = await handlers.get(payment.purpose).checkoutInfo(paymentId);
      const pageUrl = webUrl(info.pagePath);
      const returnUrl = webUrl(info.returnPath);
      const gateway = router.byChannel(payment.channel);

      let gatewayCheckout;
      if (payment.gateway_payment_id) {
        gatewayCheckout = await gatewayCall(() =>
          gateway.describeCheckout(payment.gateway_payment_id),
        );
      } else {
        const created = await gatewayCall(() =>
          gateway.createPayment({
            paymentId,
            amountOre: payment.amount_ore,
            method: payment.method,
            pageUrl,
            returnUrl,
            description: info.description,
          }),
        ).catch((err) => {
          logger.error(
            { err, paymentId, requestId: ctx.requestId ?? null },
            'Betalingen kunne ikke oprettes hos gatewayen',
          );
          throw err;
        });
        const { rows } = await db.query(
          `UPDATE payments SET gateway_payment_id = $2
            WHERE id = $1 AND gateway_payment_id IS NULL
            RETURNING *`,
          [paymentId, created.gatewayPaymentId],
        );
        if (rows[0]) {
          payment = rows[0];
          gatewayCheckout = created.checkout;
        } else {
          // Et samtidigt kald nåede først: brug dens betaling og annullér den overskydende.
          await gatewayCall(() => gateway.cancel(created.gatewayPaymentId)).catch(() => {});
          payment = await getPayment(paymentId);
          gatewayCheckout = await gatewayCall(() =>
            gateway.describeCheckout(payment.gateway_payment_id),
          );
        }
      }

      return {
        netsPaymentId: null,
        netsCheckoutKey: null,
        netsCheckoutScriptUrl: null,
        hostedPaymentPageUrl: null,
        simulatedPaymentId: null,
        ...gatewayCheckout,
        purchaseId: info.recordId,
        amountOre: payment.amount_ore,
        banners: [TEST_BANNER, CHANNEL_BANNERS[payment.channel]],
        returnUrl,
      };
    },

    /**
     * Verificerer betalingen hos gatewayen (R4). Idempotent. Svarer gatewayen ikke, afventer
     * betalingen stadig. Låst række eller databasetimeout → DatabaseUnavailableError (503).
     * @param {'return' | 'webhook' | 'status_poll' | 'reconcile_job'} via
     * @param {{ requestId?: string }} [ctx]
     */
    async verify(paymentId, via, ctx = {}) {
      return db.withTransaction(async (tx) => {
        const payment = await loadForUpdate(tx, paymentId);
        if (payment.status !== 'pending' || !payment.gateway_payment_id) return payment;
        return (await resolveWithGateway(tx, payment, via, ctx, 'verify')) ?? payment;
      });
    },

    /**
     * Annullerer en afventende betaling hos gatewayen (FR-014). Er beløbet allerede trukket,
     * bekræftes betalingen i stedet. Afgjort → 409 ALREADY_SETTLED. Timeout → 504.
     */
    async cancel(paymentId, reason, ctx = {}) {
      return db.withTransaction(async (tx) => {
        const payment = await loadForUpdate(tx, paymentId);
        if (payment.status !== 'pending') {
          throw new ConflictError(
            'ALREADY_SETTLED',
            'Betalingen er allerede afgjort og kan ikke annulleres.',
          );
        }
        if (payment.gateway_payment_id) {
          const resolved = await resolveWithGateway(tx, payment, 'status_poll', ctx, 'cancel');
          if (resolved) return resolved;
          const gateway = router.byChannel(payment.channel);
          await gatewayCall(() => gateway.cancel(payment.gateway_payment_id));
        }
        return settle(tx, payment, 'cancelled', reason);
      });
    },

    /**
     * Udløber en betaling, der har afventet for længe (R5). Er beløbet trukket, bekræftes den.
     * Svarer gatewayen ikke, prøves igen ved næste kørsel.
     */
    async expire(paymentId, ctx = {}) {
      return db.withTransaction(async (tx) => {
        const payment = await loadForUpdate(tx, paymentId);
        if (payment.status !== 'pending') return payment;
        if (payment.gateway_payment_id) {
          let resolved;
          try {
            resolved = await resolveWithGateway(tx, payment, 'reconcile_job', ctx, 'expire');
            if (resolved) return resolved;
            const gateway = router.byChannel(payment.channel);
            await gatewayCall(() => gateway.cancel(payment.gateway_payment_id));
          } catch (err) {
            logger.warn({ err, paymentId }, 'Udløb udskudt: gatewayen svarede ikke');
            return payment;
          }
        }
        return settle(tx, payment, 'expired', 'expired');
      });
    },
  };
}
