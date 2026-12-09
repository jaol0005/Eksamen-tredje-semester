// PaymentService – den fælles betaling for frokost og takeaway (C2, C8, C9, fase 1 T018).
//
// Regler:
// - En betaling bliver kun 'confirmed', når backenden selv har hentet den hos gatewayen (Nets)
//   og fundet det rigtige beløb og den rigtige reference, og beløbet er trukket.
// - 'confirmed' og formålets onConfirmed-hook (fx frokostkøb eller takeaway 'paid') skrives i
//   samme databasetransaktion; fejler noget, rulles alt tilbage, og betalingen forbliver 'pending'.
// - Gentagne og samtidige verify() giver én bekræftelse (betinget UPDATE under rækkelås).
// - En sen bekræftelse af en betaling, vi allerede har opgivet, annulleres/refunderes hos Nets.
import { query, withTransaction } from '../../db/index.js';
import { logger } from '../../lib/logger.js';
import { GatewayError, GatewayTimeoutError } from '../../adapters/payment-gateway/PaymentGateway.js';

export class PaymentHookRejected extends Error {
  constructor(message) {
    super(message);
    this.name = 'PaymentHookRejected';
  }
}

const PAYMENT_COLUMNS = `id, user_id, outlet_id, purpose, guest_type, method, method_simulated, amount_ore, status,
  failure_reason, gateway, gateway_payment_id, checkout_url, charge_id, source, is_test, created_at, confirmed_at, failed_at`;

export class PaymentService {
  constructor({ gateway, gatewayName, publicWebUrl, publicApiUrl, webhookAuth }) {
    this.gateway = gateway;
    this.gatewayName = gatewayName;
    this.publicWebUrl = publicWebUrl.replace(/\/$/, '');
    this.publicApiUrl = publicApiUrl.replace(/\/$/, '');
    this.webhookAuth = webhookAuth;
    this.hooks = new Map();
  }

  /** Et modul (lunch, takeaway, senere fase 3) registrerer, hvad der sker ved bekræftelse/fejl. */
  registerPurpose(purpose, { onConfirmed, onFailed, returnPath, cancelPath }) {
    this.hooks.set(purpose, { onConfirmed, onFailed, returnPath, cancelPath });
  }

  hooksFor(purpose) {
    const h = this.hooks.get(purpose);
    if (!h) throw new Error(`Intet formål registreret for '${purpose}'`);
    return h;
  }

  /** Opretter betalingen som 'pending' i kalderens transaktion (sammen med købet/bestillingen). */
  async createPending(client, { userId, outletId, purpose, guestType, method, amountOre }) {
    // Apple Pay og MobilePay gennemføres med testkort og markeres som simuleret (research R2).
    const simulated = method !== 'card';
    const { rows } = await client.query(
      `INSERT INTO payments (user_id, outlet_id, purpose, guest_type, method, method_simulated, amount_ore, gateway, is_test)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
       RETURNING ${PAYMENT_COLUMNS}`,
      [userId, outletId, purpose, guestType, method, simulated, amountOre, this.gatewayName],
    );
    return rows[0];
  }

  async get(paymentId, client = null) {
    const runner = client ?? { query };
    const { rows } = await runner.query(`SELECT ${PAYMENT_COLUMNS} FROM payments WHERE id = $1`, [paymentId]);
    return rows[0] ?? null;
  }

  /**
   * Opretter betalingen hos gatewayen efter commit og gemmer gatewayens id og betalingssidens adresse.
   * Fejler oprettelsen, sættes betalingen 'failed' (gateway_error), og fejlen kastes videre.
   */
  async start(paymentId, { description, returnQuery }) {
    const payment = await this.get(paymentId);
    const hooks = this.hooksFor(payment.purpose);
    const returnUrl = `${this.publicWebUrl}${hooks.returnPath}?${returnQuery}`;
    const cancelUrl = `${this.publicWebUrl}${hooks.cancelPath ?? hooks.returnPath}?${returnQuery}&cancelled=1`;
    try {
      const { gatewayPaymentId, checkoutUrl } = await this.gateway.createPayment({
        paymentId,
        // Vores betalings-id er referencen hos Nets, så bekræftelsen knyttes til den rigtige transaktion.
        reference: paymentId,
        amountOre: payment.amount_ore,
        method: payment.method, // bruges kun af testgatewayens simulerede sider
        description,
        returnUrl,
        cancelUrl,
        webhookUrl: `${this.publicApiUrl}/payments/webhooks/nets`,
        webhookAuth: this.webhookAuth,
      });
      await query(`UPDATE payments SET gateway_payment_id = $2, checkout_url = $3 WHERE id = $1`, [
        paymentId,
        gatewayPaymentId,
        checkoutUrl,
      ]);
      return { gatewayPaymentId, checkoutUrl };
    } catch (err) {
      logger.error({ paymentId, err: { name: err.name, message: err.message } }, 'Betalingen kunne ikke oprettes hos gatewayen');
      await this.markFailed(paymentId, 'gateway_error').catch((e) =>
        logger.error({ paymentId, err: { message: e.message } }, 'Kunne ikke markere betaling som fejlet'),
      );
      throw err;
    }
  }

  /** Sætter en afventende betaling 'failed' og kalder formålets onFailed-hook i samme transaktion. */
  async markFailed(paymentId, reason, client = null) {
    const run = async (c) => {
      const { rows } = await c.query(
        `UPDATE payments SET status = 'failed', failure_reason = $2, failed_at = now()
         WHERE id = $1 AND status = 'pending' RETURNING ${PAYMENT_COLUMNS}`,
        [paymentId, reason],
      );
      if (rows[0]) await this.hooksFor(rows[0].purpose).onFailed?.(c, rows[0]);
      return rows[0] ?? null;
    };
    return client ? run(client) : withTransaction(run);
  }

  /**
   * Verificerer betalingen hos gatewayen. Kaldes af tilbagevenden fra Nets, af webhooket og af
   * jobbet for afventende betalinger. Returnerer { payment, gatewayTimeout }.
   */
  async verify(paymentId) {
    const payment = await this.get(paymentId);
    if (!payment) return { payment: null };
    if (payment.status === 'confirmed') return { payment };
    if (!payment.gateway_payment_id) return { payment };
    if (payment.status === 'failed') {
      await this.handleLateConfirmation(payment);
      return { payment };
    }

    let remote;
    try {
      remote = await this.gateway.getPayment(payment.gateway_payment_id);
    } catch (err) {
      if (err instanceof GatewayTimeoutError) {
        logger.warn({ paymentId }, 'Nets svarede ikke ved verificering; betalingen afventer');
        return { payment, gatewayTimeout: true };
      }
      throw err;
    }

    if (remote.status === 'declined' || remote.status === 'cancelled') {
      const failed = await this.markFailed(paymentId, remote.status);
      return { payment: failed ?? (await this.get(paymentId)) };
    }
    if (remote.status === 'pending' || remote.status === 'refunded') return { payment };

    // Reserveret eller trukket: beløb og reference skal stemme med vores egen betaling (C2).
    const reservedOrCharged = Math.max(remote.reservedOre, remote.chargedOre);
    if (remote.reference !== payment.id || reservedOrCharged !== payment.amount_ore || remote.amountOre !== payment.amount_ore) {
      logger.error(
        { paymentId, gatewayPaymentId: payment.gateway_payment_id },
        'Beløb eller reference hos Nets stemmer ikke; betalingen afvises',
      );
      const failed = await this.markFailed(paymentId, 'amount_mismatch');
      await this.releaseAtGateway(payment, remote).catch(() => {});
      return { payment: failed ?? (await this.get(paymentId)) };
    }

    let chargeId = remote.chargeId ?? null;
    if (remote.status === 'reserved') {
      try {
        ({ chargeId } = await this.gateway.charge(payment.gateway_payment_id, payment.amount_ore, payment.id));
      } catch (err) {
        if (err instanceof GatewayTimeoutError) return { payment, gatewayTimeout: true };
        throw err;
      }
    }

    // Bekræftelse + formålets hook i én transaktion under rækkelås.
    let rejected = false;
    let lateAfterFailure = false;
    const confirmed = await withTransaction(async (client) => {
      const { rows } = await client.query(`SELECT ${PAYMENT_COLUMNS} FROM payments WHERE id = $1 FOR UPDATE`, [paymentId]);
      const locked = rows[0];
      if (locked.status === 'confirmed') return locked;
      if (locked.status === 'failed') {
        lateAfterFailure = true;
        return locked;
      }
      const { rows: updated } = await client.query(
        `UPDATE payments SET status = 'confirmed', confirmed_at = now(), charge_id = $2
         WHERE id = $1 AND status = 'pending' RETURNING ${PAYMENT_COLUMNS}`,
        [paymentId, chargeId],
      );
      try {
        await client.query('SAVEPOINT hook');
        await this.hooksFor(locked.purpose).onConfirmed(client, updated[0]);
        await client.query('RELEASE SAVEPOINT hook');
        return updated[0];
      } catch (err) {
        if (!(err instanceof PaymentHookRejected)) throw err;
        await client.query('ROLLBACK TO SAVEPOINT hook');
        rejected = true;
        const { rows: failedRows } = await client.query(
          `UPDATE payments SET status = 'failed', confirmed_at = NULL, failure_reason = 'rejected', failed_at = now()
           WHERE id = $1 RETURNING ${PAYMENT_COLUMNS}`,
          [paymentId],
        );
        await this.hooksFor(locked.purpose).onFailed?.(client, failedRows[0]);
        logger.warn({ paymentId, reason: err.message }, 'Betalingen blev afvist af formålet og frigives hos Nets');
        return failedRows[0];
      }
    });

    if (rejected || lateAfterFailure) {
      await this.releaseAtGateway({ ...payment, charge_id: chargeId }, { ...remote, status: 'charged' });
    }
    return { payment: confirmed };
  }

  /** Nets har reserveret/trukket en betaling, som vi allerede har opgivet: frigiv beløbet. */
  async handleLateConfirmation(payment) {
    let remote;
    try {
      remote = await this.gateway.getPayment(payment.gateway_payment_id);
    } catch {
      return;
    }
    if (remote.status === 'reserved' || remote.status === 'charged') {
      logger.warn({ paymentId: payment.id }, 'Sen bekræftelse af en opgivet betaling; beløbet frigives hos Nets');
      await this.releaseAtGateway(payment, remote);
    }
  }

  async releaseAtGateway(payment, remote) {
    try {
      if (remote.status === 'charged') {
        await this.gateway.refund(payment.gateway_payment_id, payment.charge_id ?? remote.chargeId, payment.amount_ore);
      } else if (remote.status === 'reserved' || remote.status === 'pending') {
        await this.gateway.cancel(payment.gateway_payment_id, payment.amount_ore);
      }
    } catch (err) {
      // Kritisk: gæsten kan være trukket uden et køb. Logges med tid og reference (C10).
      logger.error(
        { paymentId: payment.id, gatewayPaymentId: payment.gateway_payment_id, err: { message: err.message } },
        'KRITISK: beløbet kunne ikke frigives hos Nets',
      );
    }
  }

  /**
   * Job (hvert 5. min): afventende betalinger ældre end maxAgeMinutes verificeres en sidste gang;
   * er de stadig ikke betalt, annulleres de hos Nets og sættes 'failed'/'expired' (R6).
   */
  async expirePending({ maxAgeMinutes = 15 } = {}) {
    const { rows } = await query(
      `SELECT id FROM payments WHERE status = 'pending' AND created_at < now() - make_interval(mins => $1) ORDER BY created_at LIMIT 200`,
      [maxAgeMinutes],
    );
    let expired = 0;
    for (const { id } of rows) {
      try {
        const { payment } = await this.verify(id);
        if (payment?.status !== 'pending') continue;
        const failed = await this.markFailed(id, 'expired');
        if (failed?.gateway_payment_id) {
          await this.gateway.cancel(failed.gateway_payment_id, failed.amount_ore).catch((err) => {
            if (!(err instanceof GatewayError)) throw err;
          });
        }
        if (failed) expired += 1;
      } catch (err) {
        logger.error({ paymentId: id, err: { message: err.message } }, 'Udløb af afventende betaling fejlede');
      }
    }
    return expired;
  }
}
