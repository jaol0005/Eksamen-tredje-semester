// Frokost (fase 1 US1, US2): køb af én frokost via den fælles PaymentService og data til
// betalingsskærmen. Prisen beregnes her ud fra den bekræftede gæstetype (FR-004, C5).
import { query, withTransaction } from '../../db/index.js';
import { errors } from '../../middleware/errors.js';
import { config } from '../../config.js';
import { danishDate } from '../../lib/time.js';
import { dailyTheme } from '../../lib/daily-theme.js';
import { GatewayTimeoutError } from '../../adapters/payment-gateway/PaymentGateway.js';
import { PaymentHookRejected } from '../payments/payment.service.js';
import { getUser } from '../users/users.service.js';
import { getActiveOutlet, toOutletDto } from '../locations/locations.service.js';
import { priceFor, listProducts } from '../catalog/catalog.service.js';

const REUSE_PENDING_MINUTES = 15; // research-fase1.md R6

const PURCHASE_SELECT = `
  SELECT lp.id AS purchase_id, lp.service_date, pr.name AS product_name, h.code AS hub_code, o.name AS outlet_name,
         p.id AS payment_id, p.amount_ore, p.guest_type, p.method, p.method_simulated, p.status, p.failure_reason,
         p.is_test, p.created_at, p.confirmed_at, p.checkout_url
  FROM lunch_purchases lp
  JOIN payments p ON p.id = lp.payment_id
  JOIN products pr ON pr.id = lp.product_id
  JOIN outlets o ON o.id = p.outlet_id
  JOIN hubs h ON h.id = o.hub_id`;

function toPurchaseDto(r) {
  return {
    purchaseId: r.purchase_id,
    serviceDate: r.service_date,
    hub: r.hub_code,
    outlet: r.outlet_name,
    productName: r.product_name,
    amountOre: r.amount_ore,
    guestType: r.guest_type,
    method: r.method,
    methodSimulated: r.method_simulated,
    status: r.status,
    failureReason: r.failure_reason,
    isTest: r.is_test,
    createdAt: new Date(r.created_at).toISOString(),
    confirmedAt: r.confirmed_at ? new Date(r.confirmed_at).toISOString() : null,
    canShowReceipt: r.status === 'confirmed' && r.service_date === danishDate(),
    checkoutUrl: r.status === 'pending' ? r.checkout_url : null,
  };
}

export function createLunchService({ paymentService }) {
  paymentService.registerPurpose('lunch', {
    returnPath: '/lunch/return',
    onConfirmed: async (client, payment) => {
      const { rows } = await client.query(`SELECT 1 FROM lunch_purchases WHERE payment_id = $1`, [payment.id]);
      if (!rows[0]) throw new PaymentHookRejected('Betalingen hører ikke til et frokostkøb');
    },
  });

  async function getMenu(userId, outletId) {
    const outlet = await getActiveOutlet(outletId);
    const user = await getUser(userId);
    const items = await listProducts({ kind: 'lunch', guestType: user.confirmed_guest_type });
    return { outlet: toOutletDto(outlet), guestType: user.confirmed_guest_type, items };
  }

  async function findPurchase(userId, purchaseId) {
    const { rows } = await query(`${PURCHASE_SELECT} WHERE lp.id = $1 AND p.user_id = $2`, [purchaseId, userId]);
    if (!rows[0]) throw errors.notFound('Købet findes ikke.');
    return rows[0];
  }

  async function createPurchase(userId, { outletId, productId, method }) {
    // Et nyt forsøg genbruger en afventende betaling, så gæsten ikke reserveres to gange (R6).
    const { rows: existing } = await query(
      `${PURCHASE_SELECT}
       WHERE p.user_id = $1 AND p.outlet_id = $2 AND p.purpose = 'lunch' AND p.status = 'pending'
         AND p.checkout_url IS NOT NULL AND p.created_at > now() - make_interval(mins => $3)
       ORDER BY p.created_at DESC LIMIT 1`,
      [userId, outletId, REUSE_PENDING_MINUTES],
    );
    if (existing[0]) {
      const r = existing[0];
      return {
        reused: true,
        body: { purchaseId: r.purchase_id, paymentId: r.payment_id, checkoutUrl: r.checkout_url, amountOre: r.amount_ore },
      };
    }

    const created = await withTransaction(async (client) => {
      await getActiveOutlet(outletId, client);
      const { rows: products } = await client.query(`SELECT id, active FROM products WHERE id = $1 AND kind = 'lunch'`, [productId]);
      if (!products[0]) throw errors.notFound('Frokosten findes ikke. Opdatér siden og prøv igen.');
      if (!products[0].active) throw errors.conflict('PRODUCT_INACTIVE', 'Frokosten kan ikke købes i appen lige nu. Betal ved kassen.');
      const user = await getUser(userId, client);
      const guestType = user.confirmed_guest_type;
      const amountOre = await priceFor(productId, guestType, new Date(), client);
      const payment = await paymentService.createPending(client, { userId, outletId, purpose: 'lunch', guestType, method, amountOre });
      const { rows } = await client.query(
        `INSERT INTO lunch_purchases (payment_id, product_id, service_date) VALUES ($1, $2, $3) RETURNING id`,
        [payment.id, productId, danishDate()],
      );
      return { purchaseId: rows[0].id, paymentId: payment.id, amountOre };
    });

    try {
      const { checkoutUrl } = await paymentService.start(created.paymentId, {
        description: 'Madkastellet frokost',
        returnQuery: `purchaseId=${created.purchaseId}`,
      });
      return { reused: false, body: { ...created, checkoutUrl } };
    } catch (err) {
      if (err instanceof GatewayTimeoutError)
        throw errors.gatewayTimeout(
          'Nets svarede ikke i tide, så betalingen blev ikke startet. Prøv igen om lidt, eller betal ved kassen.',
        );
      throw errors.badGateway('Betalingen kunne ikke startes hos Nets. Prøv igen om lidt, eller betal ved kassen.');
    }
  }

  async function getPurchase(userId, purchaseId) {
    return toPurchaseDto(await findPurchase(userId, purchaseId));
  }

  async function verifyPurchase(userId, purchaseId) {
    const r = await findPurchase(userId, purchaseId);
    await paymentService.verify(r.payment_id); // ved timeout forbliver købet 'pending'
    return getPurchase(userId, purchaseId);
  }

  async function listMine(userId) {
    const { rows } = await query(`${PURCHASE_SELECT} WHERE p.user_id = $1 ORDER BY p.created_at DESC LIMIT 100`, [userId]);
    return rows.map(toPurchaseDto);
  }

  async function getReceipt(userId, purchaseId) {
    const r = await findPurchase(userId, purchaseId);
    if (r.status !== 'confirmed') {
      throw errors.conflict(
        'PAYMENT_NOT_CONFIRMED',
        'Betalingen er ikke bekræftet, så der er ingen betalingsskærm. Betal igen eller ved kassen.',
      );
    }
    const today = danishDate();
    if (r.service_date !== today) {
      throw errors.gone('RECEIPT_EXPIRED', 'Betalingsskærmen gælder kun på købsdagen. Køb en ny frokost i dag.');
    }
    return {
      purchaseId: r.purchase_id,
      isTest: r.is_test,
      label: 'Testbetaling',
      serviceDate: r.service_date,
      hub: r.hub_code,
      outlet: r.outlet_name,
      productName: r.product_name,
      paidAt: new Date(r.confirmed_at).toISOString(),
      theme: dailyTheme(today, config().DAILY_THEME_SECRET),
    };
  }

  return { getMenu, createPurchase, getPurchase, verifyPurchase, listMine, getReceipt };
}
