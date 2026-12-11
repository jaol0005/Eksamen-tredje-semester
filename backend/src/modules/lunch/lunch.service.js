// Frokost (fase 1 US1, US2): køb af frokost via den fælles PaymentService og data til betalingsskærmen.
// Efter feedback 11/12: alle med login er medarbejdere og betaler medarbejderprisen. Eksterne gæster har
// ikke login; medarbejderen kan tage op til MAX_GUESTS gæster med til gæsteprisen. Billetten gælder hele
// købsdagen og kan vises flere gange, fx hvis man går op igen. Prisen beregnes altid her (FR-004, C5).
import { query, withTransaction } from '../../db/index.js';
import { errors } from '../../middleware/errors.js';
import { config } from '../../config.js';
import { danishDate } from '../../lib/time.js';
import { dailyTheme } from '../../lib/daily-theme.js';
import { GatewayTimeoutError } from '../../adapters/payment-gateway/PaymentGateway.js';
import { PaymentHookRejected } from '../payments/payment.service.js';
import { getActiveOutlet, toOutletDto } from '../locations/locations.service.js';
import { priceFor, listProducts } from '../catalog/catalog.service.js';

const REUSE_PENDING_MINUTES = 15; // research-fase1.md R6
export const MAX_GUESTS = 5;
const EMPLOYEE = 'internal'; // prices.guest_type for medarbejderprisen
const GUEST = 'external'; // prices.guest_type for gæsteprisen

const PURCHASE_SELECT = `
  SELECT lp.id AS purchase_id, lp.service_date, lp.guest_count, lp.guest_unit_price_ore,
         pr.name AS product_name, h.code AS hub_code, o.name AS outlet_name,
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
    guestCount: r.guest_count,
    guestUnitPriceOre: r.guest_count > 0 ? r.guest_unit_price_ore : null,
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

export function createLunchService({ paymentService, menuService }) {
  paymentService.registerPurpose('lunch', {
    returnPath: '/lunch/return',
    onConfirmed: async (client, payment) => {
      const { rows } = await client.query(`SELECT 1 FROM lunch_purchases WHERE payment_id = $1`, [payment.id]);
      if (!rows[0]) throw new PaymentHookRejected('Betalingen hører ikke til et frokostkøb');
    },
  });

  async function getMenu(userId, outletId) {
    const outlet = await getActiveOutlet(outletId);
    const items = await listProducts({ kind: 'lunch', guestType: EMPLOYEE });
    const guestPrices = new Map((await listProducts({ kind: 'lunch', guestType: GUEST })).map((p) => [p.id, p.priceOre]));
    const today = await menuService.getDay(danishDate());
    return {
      outlet: toOutletDto(outlet),
      todaysMenu: today ? { title: today.title, description: today.description } : null,
      maxGuests: MAX_GUESTS,
      items: items.map((i) => ({ ...i, guestPriceOre: guestPrices.get(i.id) ?? null })),
    };
  }

  async function findPurchase(userId, purchaseId) {
    const { rows } = await query(`${PURCHASE_SELECT} WHERE lp.id = $1 AND p.user_id = $2`, [purchaseId, userId]);
    if (!rows[0]) throw errors.notFound('Købet findes ikke.');
    return rows[0];
  }

  async function createPurchase(userId, { outletId, productId, method, guestCount = 0 }) {
    // Et nyt forsøg med samme indhold genbruger en afventende betaling, så der ikke reserveres to gange (R6).
    const { rows: existing } = await query(
      `${PURCHASE_SELECT}
       WHERE p.user_id = $1 AND p.outlet_id = $2 AND p.purpose = 'lunch' AND p.status = 'pending'
         AND p.checkout_url IS NOT NULL AND p.created_at > now() - make_interval(mins => $3)
         AND lp.product_id = $4 AND lp.guest_count = $5
       ORDER BY p.created_at DESC LIMIT 1`,
      [userId, outletId, REUSE_PENDING_MINUTES, productId, guestCount],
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
      const now = new Date();
      const employeeOre = await priceFor(productId, EMPLOYEE, now, client);
      const guestUnitOre = guestCount > 0 ? await priceFor(productId, GUEST, now, client) : 0;
      const amountOre = employeeOre + guestCount * guestUnitOre;
      const payment = await paymentService.createPending(client, {
        userId,
        outletId,
        purpose: 'lunch',
        guestType: EMPLOYEE,
        method,
        amountOre,
      });
      const { rows } = await client.query(
        `INSERT INTO lunch_purchases (payment_id, product_id, service_date, guest_count, guest_unit_price_ore)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [payment.id, productId, danishDate(), guestCount, guestUnitOre],
      );
      return { purchaseId: rows[0].id, paymentId: payment.id, amountOre };
    });

    try {
      const { checkoutUrl } = await paymentService.start(created.paymentId, {
        description: guestCount > 0 ? `Madkastellet frokost + ${guestCount} gæst${guestCount > 1 ? 'er' : ''}` : 'Madkastellet frokost',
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
      guestCount: r.guest_count,
      validAllDay: true,
      paidAt: new Date(r.confirmed_at).toISOString(),
      theme: dailyTheme(today, config().DAILY_THEME_SECRET),
    };
  }

  return { getMenu, createPurchase, getPurchase, verifyPurchase, listMine, getReceipt };
}
