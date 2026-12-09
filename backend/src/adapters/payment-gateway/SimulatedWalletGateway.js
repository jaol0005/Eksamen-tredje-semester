// SimulatedWalletGateway: Apple Pay altid og MobilePay, når MOBILEPAY_MODE=simulated (R2, R3, R15).
// Gemmer sin egen tilstand i simulated_gateway_payments, så verify() kan spørge den ligesom Nets.
// Godkendelse ændrer kun den simulerede gateways tilstand; betalingen bekræftes først af verify().
import { ConflictError, GatewayError, NotFoundError } from '../../http/errors.js';
import { PaymentGateway } from './PaymentGateway.js';

const OUTCOME = {
  created: 'created',
  authorized: 'reserved_only',
  charged: 'charged',
  declined: 'declined',
  cancelled: 'cancelled',
};

export class SimulatedWalletGateway extends PaymentGateway {
  /** @param {{ db: ReturnType<typeof import('../../db/index.js').createDb> }} deps */
  constructor({ db }) {
    super();
    this.db = db;
  }

  async #row(id) {
    const { rows } = await this.db.query(`SELECT * FROM simulated_gateway_payments WHERE id = $1`, [
      id,
    ]);
    if (!rows[0]) throw new GatewayError('Den simulerede betaling findes ikke.');
    return rows[0];
  }

  #checkout(id) {
    return { type: 'simulated', simulatedPaymentId: id };
  }

  async createPayment({ paymentId, amountOre, method }) {
    if (method !== 'mobilepay' && method !== 'apple_pay') {
      throw new GatewayError(`Metoden ${method} kan ikke simuleres.`);
    }
    // Idempotent pr. betaling (payment_id er UNIQUE).
    const { rows } = await this.db.query(
      `INSERT INTO simulated_gateway_payments (payment_id, method, amount_ore)
       VALUES ($1, $2, $3)
       ON CONFLICT (payment_id) DO UPDATE SET updated_at = simulated_gateway_payments.updated_at
       RETURNING id`,
      [paymentId, method, amountOre],
    );
    return { gatewayPaymentId: rows[0].id, checkout: this.#checkout(rows[0].id) };
  }

  async describeCheckout(gatewayPaymentId) {
    await this.#row(gatewayPaymentId);
    return this.#checkout(gatewayPaymentId);
  }

  async getPayment(gatewayPaymentId) {
    const row = await this.#row(gatewayPaymentId);
    const reserved = ['authorized', 'charged', 'cancelled'].includes(row.status)
      ? row.amount_ore
      : 0;
    return {
      reference: row.payment_id,
      reservedOre: row.status === 'cancelled' ? 0 : reserved,
      chargedOre: row.status === 'charged' ? row.amount_ore : 0,
      cancelledOre: row.status === 'cancelled' ? row.amount_ore : 0,
      outcome: OUTCOME[row.status],
    };
  }

  /** Idempotent: en allerede trukket betaling trækkes ikke igen. */
  async charge(gatewayPaymentId, amountOre) {
    const { rows } = await this.db.query(
      `UPDATE simulated_gateway_payments SET status = 'charged', updated_at = now()
        WHERE id = $1 AND status IN ('authorized', 'charged') AND amount_ore = $2
        RETURNING amount_ore`,
      [gatewayPaymentId, amountOre],
    );
    if (!rows[0]) throw new GatewayError('Den simulerede betaling er ikke godkendt.');
    return { chargedOre: rows[0].amount_ore };
  }

  async cancel(gatewayPaymentId) {
    await this.db.query(
      `UPDATE simulated_gateway_payments SET status = 'cancelled', updated_at = now()
        WHERE id = $1 AND status IN ('created', 'authorized')`,
      [gatewayPaymentId],
    );
  }

  // --- Bruges af den simulerede skærm (simulated.routes.js) ---

  /** Rækken til skærmen, eller 404. */
  async find(id) {
    const { rows } = await this.db.query(`SELECT * FROM simulated_gateway_payments WHERE id = $1`, [
      id,
    ]);
    if (!rows[0]) throw new NotFoundError('Betalingen findes ikke.');
    return rows[0];
  }

  /** Gæsten har godkendt på den simulerede skærm. Kun fra 'created'. */
  async authorize(id) {
    return this.#transition(id, 'authorized');
  }

  /** Gæsten har afvist på den simulerede skærm. Kun fra 'created'. */
  async decline(id) {
    return this.#transition(id, 'declined');
  }

  async #transition(id, status) {
    const { rows } = await this.db.query(
      `UPDATE simulated_gateway_payments SET status = $2, updated_at = now()
        WHERE id = $1 AND status = 'created'
        RETURNING *`,
      [id, status],
    );
    if (!rows[0]) {
      throw new ConflictError(
        'ALREADY_SETTLED',
        'Betalingen er allerede godkendt eller afvist. Gå tilbage til dit køb.',
      );
    }
    return rows[0];
  }
}
