// Takeaway (fase 2): bestilling, betaling gennem den fælles PaymentService, køkkenets oversigt og
// status. Prisen beregnes altid her ud fra den bekræftede gæstetype (FR-004, FR-008, C5).
import { query, withTransaction } from '../../db/index.js';
import { errors } from '../../middleware/errors.js';
import { getUser } from '../users/users.service.js';
import { priceFor } from '../catalog/catalog.service.js';
import { GatewayTimeoutError } from '../../adapters/payment-gateway/PaymentGateway.js';
import { PaymentHookRejected } from '../payments/payment.service.js';
import { availableSlots, validatePickup } from './slots.js';
import { formatOrderNumber, nextDailyNumber } from './order-number.js';
import { config } from '../../config.js';
import { danishDate } from '../../lib/time.js';
import { dailyTheme } from '../../lib/daily-theme.js';

// Statusser, hvor bestillingen er betalt; kun de kan vise dagens visuelle udtryk fra fase 1 (C3).
const EMPLOYEE_PRICE = 'internal'; // prices.guest_type for medarbejderprisen

const THEMED_STATUSES = ['paid', 'ready', 'handed_out'];

/**
 * Dagens visuelle udtryk vises kun på afhentningsdagen (dansk tid), så en bekræftelse fra en
 * tidligere dag ikke ligner en fra i dag (C3, FR-014).
 */
function themeFor(r) {
  const today = danishDate();
  if (!THEMED_STATUSES.includes(r.status) || r.pickup_date !== today) return null;
  return dailyTheme(today, config().DAILY_THEME_SECRET);
}

export const MAX_ITEMS_PER_ORDER = 20; // spec2 Assumptions
export const STAFF_STATUSES = ['paid', 'ready', 'handed_out', 'not_collected'];

const ORDER_SELECT = `
  SELECT o.*, h.code AS hub_code, ot.name AS outlet_name, u.name AS guest_name,
         p.method, p.method_simulated, p.checkout_url, p.failure_reason
  FROM takeaway_orders o
  JOIN outlets ot ON ot.id = o.outlet_id
  JOIN hubs h ON h.id = ot.hub_id
  JOIN users u ON u.id = o.user_id
  JOIN payments p ON p.id = o.payment_id`;

async function linesFor(orderIds) {
  if (orderIds.length === 0) return new Map();
  const { rows } = await query(
    `SELECT l.order_id, l.product_id, pr.name, l.quantity, l.unit_price_ore, l.line_total_ore
     FROM takeaway_order_lines l JOIN products pr ON pr.id = l.product_id
     WHERE l.order_id = ANY($1) ORDER BY pr.name`,
    [orderIds],
  );
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.order_id)) map.set(r.order_id, []);
    map.get(r.order_id).push({
      productId: r.product_id,
      name: r.name,
      quantity: r.quantity,
      unitPriceOre: r.unit_price_ore,
      lineTotalOre: r.line_total_ore,
    });
  }
  return map;
}

function toOrderDto(r, lines = [], { staff = false } = {}) {
  const dto = {
    id: r.id,
    orderNumber: formatOrderNumber(r.daily_number),
    status: r.status,
    hub: r.hub_code,
    outlet: r.outlet_name,
    pickupAt: new Date(r.pickup_at).toISOString(),
    totalOre: r.total_ore,
    paymentMethod: r.method,
    methodSimulated: r.method_simulated,
    isTest: r.is_test,
    checkoutUrl: r.status === 'pending_payment' ? r.checkout_url : null,
    failureReason: r.status === 'failed' ? r.failure_reason : null,
    lines,
    createdAt: new Date(r.created_at).toISOString(),
    theme: themeFor(r),
  };
  if (staff) dto.guestName = r.guest_name;
  return dto;
}

async function loadOrders(where, params, opts) {
  const { rows } = await query(`${ORDER_SELECT} ${where}`, params);
  const lines = await linesFor(rows.map((r) => r.id));
  return rows.map((r) => toOrderDto(r, lines.get(r.id) ?? [], opts));
}

async function getSettings(outletId, client = null) {
  const runner = client ?? { query };
  const { rows } = await runner.query(
    `SELECT s.*, o.active AND h.active AS is_open FROM takeaway_settings s
     JOIN outlets o ON o.id = s.outlet_id JOIN hubs h ON h.id = o.hub_id WHERE s.outlet_id = $1`,
    [outletId],
  );
  if (!rows[0]) throw errors.notFound('Salgsstedet udleverer ikke takeaway. Vælg et andet afhentningssted.');
  if (!rows[0].is_open) throw errors.conflict('OUTLET_INACTIVE', 'Afhentningsstedet er lukket i appen. Vælg et andet afhentningssted.');
  return rows[0];
}

export function createTakeawayService({ paymentService }) {
  // Takeaway bruger den samme betaling som frokost (C8): kun et nyt formål med egne hooks.
  paymentService.registerPurpose('takeaway', {
    returnPath: '/takeaway/return',
    onConfirmed: async (client, payment) => {
      const { rowCount } = await client.query(
        `UPDATE takeaway_orders SET status = 'paid', paid_at = now() WHERE payment_id = $1 AND status = 'pending_payment'`,
        [payment.id],
      );
      if (rowCount !== 1) throw new PaymentHookRejected('Bestillingen afventer ikke længere betaling');
    },
    onFailed: async (client, payment) => {
      await client.query(
        `UPDATE takeaway_orders SET status = 'failed', closed_at = now() WHERE payment_id = $1 AND status = 'pending_payment'`,
        [payment.id],
      );
    },
  });

  async function listOutlets(userId) {
    const user = await getUser(userId);
    const { rows } = await query(
      `SELECT o.id, o.name, h.code AS hub_code, h.id AS hub_id FROM takeaway_settings s
       JOIN outlets o ON o.id = s.outlet_id JOIN hubs h ON h.id = o.hub_id
       WHERE o.active AND h.active ORDER BY (h.id = $1) DESC, h.code, o.name`,
      [user.default_hub_id],
    );
    return rows.map((r) => ({ outletId: r.id, name: r.name, hubCode: r.hub_code, isDefaultHub: r.hub_id === user.default_hub_id }));
  }

  async function getMenu(userId, outletId) {
    await getSettings(outletId);
    const { rows } = await query(
      `SELECT p.id, p.name, p.description, pr.amount_ore
       FROM products p
       JOIN product_outlets po ON po.product_id = p.id AND po.outlet_id = $1
       JOIN prices pr ON pr.product_id = p.id AND pr.guest_type = $2 AND pr.valid_from <= $3 AND (pr.valid_to IS NULL OR pr.valid_to > $3)
       WHERE p.kind = 'takeaway' AND p.active ORDER BY p.name`,
      [outletId, EMPLOYEE_PRICE, new Date()],
    );
    return rows.map((r) => ({ productId: r.id, name: r.name, description: r.description, priceOre: r.amount_ore }));
  }

  async function getSlots(outletId, date) {
    const settings = await getSettings(outletId);
    return availableSlots(settings, date, new Date());
  }

  async function createOrder(userId, { outletId, pickupAt, paymentMethod, lines }) {
    const totalItems = lines.reduce((s, l) => s + l.quantity, 0);
    if (totalItems > MAX_ITEMS_PER_ORDER) {
      throw errors.badRequest(
        `En bestilling kan højst have ${MAX_ITEMS_PER_ORDER} retter i alt. Fjern nogle retter, eller kontakt kantinen om mødeforplejning.`,
      );
    }
    if (new Set(lines.map((l) => l.productId)).size !== lines.length) {
      throw errors.badRequest('Den samme ret står flere gange. Ret antallet på én linje i stedet.');
    }
    const pickup = new Date(pickupAt);
    const now = new Date();

    const created = await withTransaction(async (client) => {
      const settings = await getSettings(outletId, client);
      const check = validatePickup(settings, pickup, now);
      if (!check.ok) {
        throw check.status === 409
          ? errors.conflict(check.code, check.message)
          : Object.assign(errors.badRequest(check.message), { code: check.code });
      }
      const guestType = EMPLOYEE_PRICE; // alle med login er medarbejdere (feedback 11/12); aldrig fra klienten (C7)

      const priced = [];
      for (const line of lines) {
        const { rows } = await client.query(
          `SELECT p.id, p.name, p.active FROM products p
           JOIN product_outlets po ON po.product_id = p.id AND po.outlet_id = $2
           WHERE p.id = $1 AND p.kind = 'takeaway'`,
          [line.productId, outletId],
        );
        if (!rows[0] || !rows[0].active) {
          throw errors.conflict(
            'PRODUCT_UNAVAILABLE',
            'En af retterne kan ikke bestilles på dette afhentningssted længere. Fjern den fra kurven og prøv igen.',
          );
        }
        const unit = await priceFor(line.productId, guestType, now, client);
        priced.push({ ...line, unit, total: unit * line.quantity });
      }
      const totalOre = priced.reduce((s, l) => s + l.total, 0);

      const payment = await paymentService.createPending(client, {
        userId,
        outletId,
        purpose: 'takeaway',
        guestType,
        method: paymentMethod,
        amountOre: totalOre,
      });
      const dailyNumber = await nextDailyNumber(client, outletId, check.pickupDate);
      const { rows: orderRows } = await client.query(
        `INSERT INTO takeaway_orders (user_id, outlet_id, pickup_at, pickup_date, daily_number, guest_type, total_ore, payment_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [userId, outletId, pickup, check.pickupDate, dailyNumber, guestType, totalOre, payment.id],
      );
      for (const l of priced) {
        await client.query(
          `INSERT INTO takeaway_order_lines (order_id, product_id, quantity, unit_price_ore, line_total_ore) VALUES ($1, $2, $3, $4, $5)`,
          [orderRows[0].id, l.productId, l.quantity, l.unit, l.total],
        );
      }
      return { orderId: orderRows[0].id, paymentId: payment.id, dailyNumber };
    });

    try {
      const { checkoutUrl } = await paymentService.start(created.paymentId, {
        description: `Madkastellet takeaway ${formatOrderNumber(created.dailyNumber)}`,
        returnQuery: `orderId=${created.orderId}`,
      });
      return { order: await getOrder(userId, created.orderId), checkoutUrl };
    } catch (err) {
      if (err instanceof GatewayTimeoutError)
        throw errors.gatewayTimeout('Nets svarede ikke i tide, så bestillingen blev ikke gennemført. Prøv igen om lidt.');
      throw errors.badGateway('Betalingen kunne ikke startes hos Nets, så bestillingen blev ikke gennemført. Prøv igen om lidt.');
    }
  }

  async function getOrderRow(userId, orderId) {
    const { rows } = await query(`SELECT id, payment_id FROM takeaway_orders WHERE id = $1 AND user_id = $2`, [orderId, userId]);
    if (!rows[0]) throw errors.notFound('Bestillingen findes ikke.');
    return rows[0];
  }

  async function getOrder(userId, orderId) {
    await getOrderRow(userId, orderId);
    return (await loadOrders('WHERE o.id = $1', [orderId]))[0];
  }

  async function verifyOrder(userId, orderId) {
    const row = await getOrderRow(userId, orderId);
    const { gatewayTimeout } = await paymentService.verify(row.payment_id);
    if (gatewayTimeout) throw errors.gatewayTimeout('Nets svarede ikke i tide. Betalingen afventer bekræftelse – tjek igen om lidt.');
    return getOrder(userId, orderId);
  }

  async function listMine(userId) {
    return loadOrders('WHERE o.user_id = $1 ORDER BY o.created_at DESC LIMIT 100', [userId]);
  }

  async function assertStaffAccess(user, outletId) {
    if (user.role === 'admin') return;
    const { rows } = await query(`SELECT 1 FROM staff_outlets WHERE user_id = $1 AND outlet_id = $2`, [user.id, outletId]);
    if (!rows[0]) throw errors.forbidden('Du har ikke adgang til dette salgssted. Vælg dit eget salgssted.');
  }

  /** Salgssteder, som personalet kan se takeaway for (admin: alle). */
  async function staffOutlets(user) {
    const { rows } = await query(
      `SELECT o.id, o.name, h.code AS hub_code FROM takeaway_settings s
       JOIN outlets o ON o.id = s.outlet_id JOIN hubs h ON h.id = o.hub_id
       WHERE $2 = 'admin' OR EXISTS (SELECT 1 FROM staff_outlets so WHERE so.user_id = $1 AND so.outlet_id = o.id)
       ORDER BY h.code, o.name`,
      [user.id, user.role],
    );
    return rows.map((r) => ({ outletId: r.id, name: r.name, hubCode: r.hub_code }));
  }

  async function listForStaff(user, outletId, date) {
    await assertStaffAccess(user, outletId);
    return loadOrders(
      `WHERE o.outlet_id = $1 AND o.pickup_date = $2 AND o.status = ANY($3) ORDER BY o.pickup_at, o.daily_number`,
      [outletId, date, STAFF_STATUSES],
      { staff: true },
    );
  }

  async function production(user, outletId, date) {
    await assertStaffAccess(user, outletId);
    const { rows } = await query(
      `SELECT o.pickup_at, l.product_id, p.name, sum(l.quantity)::integer AS quantity
       FROM takeaway_orders o JOIN takeaway_order_lines l ON l.order_id = o.id JOIN products p ON p.id = l.product_id
       WHERE o.outlet_id = $1 AND o.pickup_date = $2 AND o.status = ANY($3)
       GROUP BY o.pickup_at, l.product_id, p.name ORDER BY o.pickup_at, p.name`,
      [outletId, date, STAFF_STATUSES],
    );
    const totals = new Map();
    const bySlot = new Map();
    for (const r of rows) {
      const t = totals.get(r.product_id) ?? { productId: r.product_id, name: r.name, quantity: 0 };
      t.quantity += r.quantity;
      totals.set(r.product_id, t);
      const key = new Date(r.pickup_at).toISOString();
      if (!bySlot.has(key)) bySlot.set(key, []);
      bySlot.get(key).push({ productId: r.product_id, name: r.name, quantity: r.quantity });
    }
    return {
      totals: [...totals.values()].sort((a, b) => a.name.localeCompare(b.name, 'da')),
      bySlot: [...bySlot.entries()].map(([pickupAt, items]) => ({ pickupAt, items })),
    };
  }

  /** Klar/udleveret med betinget UPDATE, så en dobbelt udlevering giver 409 (FR-020). */
  async function setStatus(user, orderId, target) {
    const { rows } = await query(`SELECT outlet_id, status FROM takeaway_orders WHERE id = $1`, [orderId]);
    if (!rows[0] || !STAFF_STATUSES.includes(rows[0].status))
      throw errors.notFound('Bestillingen findes ikke blandt de betalte bestillinger.');
    await assertStaffAccess(user, rows[0].outlet_id);
    const from = target === 'ready' ? ['paid'] : ['paid', 'ready'];
    const col = target === 'ready' ? 'ready_at' : 'handed_out_at';
    const { rowCount } = await query(`UPDATE takeaway_orders SET status = $2, ${col} = now() WHERE id = $1 AND status = ANY($3)`, [
      orderId,
      target,
      from,
    ]);
    if (rowCount === 0) {
      const current = (await query(`SELECT status FROM takeaway_orders WHERE id = $1`, [orderId])).rows[0].status;
      if (current === 'handed_out') throw errors.conflict('ALREADY_HANDED_OUT', 'Bestillingen er allerede udleveret.');
      if (current === 'ready' && target === 'ready') throw errors.conflict('ALREADY_READY', 'Bestillingen er allerede markeret som klar.');
      throw errors.conflict('INVALID_STATUS', 'Bestillingen kan ikke ændres i sin nuværende status. Opdatér oversigten.');
    }
    return (await loadOrders('WHERE o.id = $1', [orderId], { staff: true }))[0];
  }

  /** Job: betalte/klar bestillinger, hvis afhentningstid er slut, bliver "Ikke afhentet" (FR-021). */
  async function markNotCollected(now = new Date()) {
    const { rowCount } = await query(
      `UPDATE takeaway_orders o SET status = 'not_collected', closed_at = now()
       FROM takeaway_settings s
       WHERE s.outlet_id = o.outlet_id AND o.status IN ('paid', 'ready')
         AND ((o.pickup_date + s.window_end) AT TIME ZONE 'Europe/Copenhagen') <= $1`,
      [now],
    );
    return rowCount;
  }

  return {
    staffOutlets,
    listOutlets,
    getMenu,
    getSlots,
    createOrder,
    getOrder,
    verifyOrder,
    listMine,
    listForStaff,
    production,
    setStatus,
    markNotCollected,
  };
}
