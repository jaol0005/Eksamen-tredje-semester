import { randomUUID } from 'node:crypto';
import { pool, withTransaction } from '../../db/index.js';
import { priceFor } from '../catalog/catalog.service.js';
import { paymentGateway } from '../../adapters/payment-gateway/index.js';
import { PaymentService } from '../payments/payment.service.js';
import { danishDate } from '../../lib/time.js';
import { config } from '../../config.js';
import { slots } from '../takeaway/takeaway.service.js';

const paymentService = new PaymentService();
const checkoutCreation = new Map();

async function createExternalCheckout({ paymentId, purchaseId, amountOre, productName, webOrigin }) {
  if (checkoutCreation.has(paymentId)) return checkoutCreation.get(paymentId);
  const pending = (async () => {
    let external;
    try { external = await paymentGateway.createPayment({ reference: purchaseId, amountOre, productName, webOrigin }); }
    catch (error) {
      if (error.code === 'GATEWAY_TIMEOUT') throw Object.assign(new Error('Betalingsudbyderen svarede ikke. Betalingen står afventende; prøv igen om lidt.'), { status: 504, code: 'GATEWAY_TIMEOUT' });
      if (config.PAYMENT_GATEWAY === 'nets_test') throw Object.assign(new Error('Nets-testmiljøet kunne ikke oprette betalingslinket.'), { status: 502, code: 'PAYMENT_GATEWAY_ERROR' });
      throw error;
    }
    await pool.query(`UPDATE payments SET gateway_payment_id=$2,checkout_url=$3
      WHERE id=$1 AND status='pending'`, [paymentId,external.gatewayPaymentId,external.checkoutUrl]);
    return external;
  })();
  checkoutCreation.set(paymentId,pending);
  try { return await pending; }
  finally { checkoutCreation.delete(paymentId); }
}

export async function getMenu(user, outletId) {
  const { rows: outlets } = await pool.query(`SELECT o.id,o.name,h.id AS hub_id,h.code AS hub_code,h.name AS hub_name
    FROM outlets o JOIN hubs h ON h.id=o.hub_id WHERE o.id=$1 AND o.active AND h.active`, [outletId]);
  if (!outlets[0]) throw Object.assign(new Error('Salgsstedet er ikke aktivt.'), { status: 404, code: 'NOT_FOUND' });
  const { rows: items } = await pool.query(`SELECT p.id,p.name,p.description,pr.amount_ore AS "amountOre"
    FROM products p JOIN prices pr ON pr.product_id=p.id WHERE p.kind='lunch' AND p.active AND pr.guest_type=$1
      AND pr.valid_from<=now() AND (pr.valid_to IS NULL OR pr.valid_to>now()) ORDER BY p.name`, [user.confirmed_guest_type]);
  const internalPrice = items[0] ? await priceFor(items[0].id, 'internal') : null;
  const externalPrice = items[0] ? await priceFor(items[0].id, 'external') : null;
  return { prices: { internal: internalPrice, external: externalPrice }, outlet: { id: outlets[0].id, name: outlets[0].name, hub: { id: outlets[0].hub_id, code: outlets[0].hub_code, name: outlets[0].hub_name } }, guestType: user.confirmed_guest_type, items };
}

export async function getAvailability(outletId, client = pool, at = null) {
  const { rows } = await client.query(`WITH current_day AS (SELECT COALESCE($2::timestamptz, now()) AS instant),
    dates AS (SELECT (instant AT TIME ZONE 'Europe/Copenhagen')::date + n AS service_date,
      (instant AT TIME ZONE 'Europe/Copenhagen')::date AS today, instant
      FROM current_day CROSS JOIN generate_series(0,7) AS n)
    SELECT d.service_date AS date,
      (EXTRACT(ISODOW FROM d.service_date) < 6 AND c.service_date IS NULL AND
        (d.service_date > d.today OR d.instant < ((d.service_date + o.lunch_close) AT TIME ZONE 'Europe/Copenhagen'))) AS available,
      (d.service_date::timestamp AT TIME ZONE 'Europe/Copenhagen') AS valid_from,
      ((d.service_date + o.lunch_open) AT TIME ZONE 'Europe/Copenhagen') AS service_from,
      ((d.service_date + o.lunch_close) AT TIME ZONE 'Europe/Copenhagen') AS valid_until
    FROM dates d JOIN outlets o ON o.id=$1 AND o.active JOIN hubs h ON h.id=o.hub_id AND h.active
    LEFT JOIN outlet_closures c ON c.outlet_id=o.id AND c.service_date=d.service_date ORDER BY d.service_date`, [outletId,at]);
  if (!rows.length) throw Object.assign(new Error('Salgsstedet er ikke aktivt.'), { status: 404, code: 'NOT_FOUND' });
  return rows;
}

export async function createPurchase(user, { outletId, productId, method = 'card', internalCount, externalCount, serviceDates, requestKey, takeaway, webOrigin = config.PUBLIC_WEB_URL }) {
  const inside = internalCount ?? (user.confirmed_guest_type === 'internal' ? 1 : 0);
  const outside = externalCount ?? (user.confirmed_guest_type === 'external' ? 1 : 0);
  if ((inside && user.confirmed_guest_type !== 'internal') || (!inside && !outside) || (user.confirmed_guest_type !== 'internal' && outside !== 1)) throw Object.assign(new Error('Antallet passer ikke til din bekræftede gæstetype.'), { status: 400, code: 'INVALID_GUEST_COUNTS' });
  if (method !== 'card') throw Object.assign(new Error('Denne betalingsmetode er ikke aktiveret i eksamensprojektet.'), { status: 400, code: 'PAYMENT_METHOD_UNAVAILABLE' });
  const purchaseId = randomUUID();
  const paymentId = randomUUID();
  const created = await withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [`${user.id}:${outletId}`]);
    if (requestKey) {
      const existing = await client.query(`SELECT lp.id AS "purchaseId",p.id AS "paymentId",p.amount_ore AS "amountOre",p.gateway_payment_id AS "gatewayPaymentId",p.checkout_url AS "checkoutUrl",p.gateway AS "paymentGateway",p.status,product.name AS "productName",p.outlet_id AS "outletId",lp.product_id AS "productId",lp.internal_count AS "internalCount",lp.external_count AS "externalCount",
        ARRAY(SELECT to_char(t.service_date,'YYYY-MM-DD') FROM lunch_tickets t WHERE t.purchase_id=lp.id ORDER BY t.service_date) AS "serviceDates",
        (SELECT json_build_object('quantity',tor.quantity,'pickupAt',tor.pickup_at) FROM takeaway_orders tor WHERE tor.payment_id=p.id) AS takeaway
        FROM payments p JOIN lunch_purchases lp ON lp.payment_id=p.id JOIN products product ON product.id=lp.product_id WHERE p.user_id=$1 AND p.request_key=$2`, [user.id,requestKey]);
      if (existing.rows[0]) {
        const previous=existing.rows[0], currentDates=[...(serviceDates ?? [danishDate()])].sort();
        if (previous.outletId !== outletId || previous.productId !== productId || previous.internalCount !== inside || previous.externalCount !== outside || previous.serviceDates.join(',') !== currentDates.join(',') || Boolean(previous.takeaway)!==Boolean(takeaway) || (takeaway && (previous.takeaway.quantity!==takeaway.quantity || Date.parse(previous.takeaway.pickupAt)!==Date.parse(takeaway.pickupAt)))) throw Object.assign(new Error('Betalingsforsøget har allerede en anden bestilling. Åbn frokost igen for at ændre den.'), {status:409,code:'IDEMPOTENCY_CONFLICT'});
        return { ...previous, reused:true };
      }
    }
    const availableDays = await getAvailability(outletId, client);
    const dates = serviceDates ?? [danishDate()];
    if (new Set(dates).size !== dates.length || dates.some((date) => !availableDays.some((day) => day.date === date && day.available))) throw Object.assign(new Error('En eller flere datoer er ikke tilgængelige. Vælg datoerne igen.'), { status: 400, code: 'INVALID_SERVICE_DATES' });
    const selectedDays = dates.map((date) => availableDays.find((day) => day.date === date)).sort((a,b) => a.date.localeCompare(b.date));
    const pending = await client.query(`SELECT lp.id AS "purchaseId",p.id AS "paymentId",p.amount_ore AS "amountOre",p.gateway_payment_id AS "gatewayPaymentId",p.checkout_url AS "checkoutUrl",p.gateway AS "paymentGateway",product.name AS "productName",lp.product_id AS "productId",lp.internal_count AS "internalCount",lp.external_count AS "externalCount",lp.receipt_expires_at IS NOT NULL AND lp.receipt_expires_at <= now() AS "pastClosing", ARRAY(SELECT to_char(t.service_date,'YYYY-MM-DD') FROM lunch_tickets t WHERE t.purchase_id=lp.id ORDER BY t.service_date) AS "serviceDates", lp.service_date AS "legacyDate",(SELECT json_build_object('quantity',tor.quantity,'pickupAt',tor.pickup_at) FROM takeaway_orders tor WHERE tor.payment_id=p.id) AS takeaway
      FROM lunch_purchases lp JOIN payments p ON p.id=lp.payment_id JOIN products product ON product.id=lp.product_id
      WHERE p.user_id=$1 AND p.outlet_id=$2 AND p.purpose='lunch' AND p.status='pending'
      ORDER BY p.created_at DESC LIMIT 1`, [user.id,outletId]);
    if (pending.rows[0]) {
      const p = pending.rows[0];
      if (p.productId !== productId) throw Object.assign(new Error('Afslut den afventende betaling, før frokosten ændres.'),{status:409,code:'PAYMENT_PENDING'});
      if (p.pastClosing) throw Object.assign(new Error('Frokostserveringen er lukket. Den afventende betaling skal først afklares.'), { status: 409, code: 'LUNCH_CLOSED' });
      if ((p.serviceDates.length ? p.serviceDates : [p.legacyDate]).join(',') !== selectedDays.map((day) => day.date).join(',')) throw Object.assign(new Error('Du har allerede en afventende betaling. Afslut den før du ændrer datoer.'), { status: 409, code: 'PAYMENT_PENDING' });
      if ((p.internalCount ?? (user.confirmed_guest_type === 'internal' ? 1 : 0)) !== inside || (p.externalCount ?? (user.confirmed_guest_type === 'external' ? 1 : 0)) !== outside) throw Object.assign(new Error('Du har allerede en afventende betaling for dette salgssted. Afslut den før du ændrer antal.'), { status: 409, code: 'PAYMENT_PENDING' });
      if(Boolean(p.takeaway)!==Boolean(takeaway)||(takeaway&&(p.takeaway.quantity!==takeaway.quantity||Date.parse(p.takeaway.pickupAt)!==Date.parse(takeaway.pickupAt)))) throw Object.assign(new Error('Afslut den afventende betaling, før takeaway ændres.'),{status:409,code:'PAYMENT_PENDING'});
      return { ...p, reused: true };
    }
    const { rows: product } = await client.query("SELECT id,name FROM products WHERE id=$1 AND kind='lunch' AND active", [productId]);
    const { rows: outlet } = await client.query(`SELECT o.id,o.hub_id, ((now() AT TIME ZONE 'Europe/Copenhagen')::date + o.lunch_close) AT TIME ZONE 'Europe/Copenhagen' AS expires_at, now() < (((now() AT TIME ZONE 'Europe/Copenhagen')::date + o.lunch_close) AT TIME ZONE 'Europe/Copenhagen') AS open_for_sale FROM outlets o JOIN hubs h ON h.id=o.hub_id WHERE o.id=$1 AND o.active AND h.active`, [outletId]);
    if (!product[0] || !outlet[0]) throw Object.assign(new Error('Frokosten eller salgsstedet er ikke tilgængeligt.'), { status: 409, code: 'NOT_AVAILABLE' });
    const internalUnit = inside ? await priceFor(productId, 'internal', new Date(), client) : null;
    const externalUnit = outside ? await priceFor(productId, 'external', new Date(), client) : null;
    const dayAmountOre = inside * (internalUnit ?? 0) + outside * (externalUnit ?? 0);
    let takeawaySettings=null;
    if(takeaway){const result=await client.query('SELECT * FROM takeaway_settings WHERE hub_id=$1 AND active',[outlet[0].hub_id]);takeawaySettings=result.rows[0];const choices=await slots(outlet[0].hub_id,client);if(!takeawaySettings||!choices.some(slot=>new Date(slot.pickupAt).getTime()===Date.parse(takeaway.pickupAt)))throw Object.assign(new Error('Afhentningstiden er ikke tilgængelig.'),{status:400,code:'INVALID_PICKUP'});}
    const amountOre = dayAmountOre * selectedDays.length + (takeaway ? takeaway.quantity*takeawaySettings.unit_price_ore : 0);
    await client.query(`INSERT INTO payments(id,user_id,outlet_id,purpose,guest_type,method,amount_ore,status,gateway,gateway_reference,source,is_test,request_key)
      VALUES($1,$2,$3,'lunch',$4,'card',$5,'pending',$6,$7,'app',true,$8)`, [paymentId,user.id,outletId,user.confirmed_guest_type,amountOre,config.PAYMENT_GATEWAY === 'fake' ? 'fake' : 'nets_test',purchaseId,requestKey ?? null]);
    await client.query('INSERT INTO lunch_purchases(id,payment_id,product_id,service_date,internal_count,external_count,internal_unit_ore,external_unit_ore,receipt_expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)', [purchaseId,paymentId,productId,selectedDays[0].date,inside,outside,internalUnit,externalUnit,selectedDays[0].valid_until]);
    for (const day of selectedDays) await client.query(`INSERT INTO lunch_tickets(purchase_id,service_date,valid_from,valid_until,internal_count,external_count,internal_unit_ore,external_unit_ore,amount_ore) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [purchaseId,day.date,day.valid_from,day.valid_until,inside,outside,internalUnit,externalUnit,dayAmountOre]);
    if(takeaway){const orderId=randomUUID();await client.query(`INSERT INTO takeaway_orders(id,payment_id,user_id,hub_id,order_number,dish,quantity,unit_price_ore,amount_ore,pickup_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[orderId,paymentId,user.id,outlet[0].hub_id,`T-${orderId.slice(0,8).toUpperCase()}`,takeawaySettings.dish,takeaway.quantity,takeawaySettings.unit_price_ore,takeaway.quantity*takeawaySettings.unit_price_ore,takeaway.pickupAt]);}
    return { purchaseId, paymentId, amountOre, productName: product[0].name, reused: false };
  });
  if (created.reused && created.status && created.status !== 'pending') return created;
  const canResumeExisting = typeof paymentGateway.hasPayment !== 'function' || paymentGateway.hasPayment(created.gatewayPaymentId);
  if (created.reused && created.checkoutUrl && canResumeExisting) return { ...created, status: 'pending' };
  const external = await createExternalCheckout({ paymentId:created.paymentId,purchaseId:created.purchaseId,amountOre:created.amountOre,productName:created.productName,webOrigin });
  return { ...created, gatewayPaymentId: external.gatewayPaymentId, paymentGateway: external.gateway, checkoutUrl: external.checkoutUrl, status: 'pending', reused: false };
}

export async function verifyPurchase(user, purchaseId) {
  const { rows } = await pool.query('SELECT user_id FROM payments p JOIN lunch_purchases lp ON lp.payment_id=p.id WHERE lp.id=$1', [purchaseId]);
  if (!rows[0] || rows[0].user_id !== user.id) throw Object.assign(new Error('Købet blev ikke fundet.'), { status: 404, code: 'NOT_FOUND' });
  return paymentService.verifyByPurchaseId(purchaseId);
}

export async function purchaseById(user, purchaseId) {
  const { rows } = await pool.query(`SELECT lp.id AS "purchaseId",lp.service_date AS "serviceDate",p.status,p.failure_reason AS "failureReason",
      p.gateway AS "paymentGateway",p.amount_ore AS "amountOre",p.guest_type AS "guestType",p.method,p.method_simulated AS "methodSimulated",
      COALESCE(lp.internal_count,CASE WHEN p.guest_type='internal' THEN 1 ELSE 0 END) AS "internalCount",COALESCE(lp.external_count,CASE WHEN p.guest_type='external' THEN 1 ELSE 0 END) AS "externalCount",lp.internal_unit_ore AS "internalUnitOre",lp.external_unit_ore AS "externalUnitOre",
      p.created_at AS "createdAt",p.confirmed_at AS "confirmedAt",COALESCE(lp.receipt_expires_at,p.confirmed_at + interval '10 minutes') AS "receiptExpiresAt",now() AS "serverTime",
      (p.status='confirmed' AND lp.service_date=(now() AT TIME ZONE 'Europe/Copenhagen')::date AND COALESCE(lp.receipt_expires_at,p.confirmed_at + interval '10 minutes') > now()) AS "canShowReceipt",p.checkout_url AS "checkoutUrl",h.name AS hub,o.name AS outlet,product.name AS "productName",
      p.is_test AS "isTest",p.user_id,(SELECT json_build_object('orderId',tor.id,'orderNumber',tor.order_number,'dish',tor.dish,'quantity',tor.quantity,'amountOre',tor.amount_ore,'pickupAt',tor.pickup_at) FROM takeaway_orders tor WHERE tor.payment_id=p.id) AS takeaway,
      ARRAY(SELECT to_char(t.service_date,'YYYY-MM-DD') FROM lunch_tickets t WHERE t.purchase_id=lp.id ORDER BY t.service_date) AS "serviceDates"
    FROM lunch_purchases lp JOIN payments p ON p.id=lp.payment_id JOIN outlets o ON o.id=p.outlet_id JOIN hubs h ON h.id=o.hub_id JOIN products product ON product.id=lp.product_id
    WHERE lp.id=$1`, [purchaseId]);
  const purchase = rows[0];
  if (!purchase || purchase.user_id !== user.id) throw Object.assign(new Error('Købet blev ikke fundet.'), { status: 404, code: 'NOT_FOUND' });
  const safePurchase = { ...purchase };
  delete safePurchase.user_id;
  return safePurchase;
}

export async function listMine(user) {
  const { rows } = await pool.query(`SELECT lp.id AS "purchaseId",lp.service_date AS "serviceDate",p.status,p.failure_reason AS "failureReason",
      p.gateway AS "paymentGateway",p.amount_ore AS "amountOre",p.guest_type AS "guestType",p.method,p.method_simulated AS "methodSimulated",
      COALESCE(lp.internal_count,CASE WHEN p.guest_type='internal' THEN 1 ELSE 0 END) AS "internalCount",COALESCE(lp.external_count,CASE WHEN p.guest_type='external' THEN 1 ELSE 0 END) AS "externalCount",lp.internal_unit_ore AS "internalUnitOre",lp.external_unit_ore AS "externalUnitOre",
      p.created_at AS "createdAt",p.confirmed_at AS "confirmedAt",COALESCE(lp.receipt_expires_at,p.confirmed_at + interval '10 minutes') AS "receiptExpiresAt",now() AS "serverTime",
      (p.status='confirmed' AND lp.service_date=(now() AT TIME ZONE 'Europe/Copenhagen')::date AND COALESCE(lp.receipt_expires_at,p.confirmed_at + interval '10 minutes') > now()) AS "canShowReceipt",p.checkout_url AS "checkoutUrl",h.name AS hub,o.name AS outlet,product.name AS "productName",
      p.is_test AS "isTest",(SELECT json_build_object('orderId',tor.id,'amountOre',tor.amount_ore,'dish',tor.dish) FROM takeaway_orders tor WHERE tor.payment_id=p.id) AS takeaway,ARRAY(SELECT to_char(t.service_date,'YYYY-MM-DD') FROM lunch_tickets t WHERE t.purchase_id=lp.id ORDER BY t.service_date) AS "serviceDates"
    FROM lunch_purchases lp JOIN payments p ON p.id=lp.payment_id JOIN outlets o ON o.id=p.outlet_id JOIN hubs h ON h.id=o.hub_id JOIN products product ON product.id=lp.product_id
    WHERE p.user_id=$1 ORDER BY p.created_at DESC`, [user.id]);
  return rows.map((row) => ({ ...row, isTest: true }));
}

// Only confirmed purchases yield tickets. Legacy purchases keep their stored expiry.
export async function listTickets(user) {
  const { rows } = await pool.query(`WITH ticket_rows AS (
    SELECT t.id,t.purchase_id,t.service_date,(t.service_date::timestamp AT TIME ZONE 'Europe/Copenhagen') AS valid_from,t.valid_until,t.internal_count,t.external_count,t.amount_ore
    FROM lunch_tickets t
    UNION ALL
    SELECT lp.id,lp.id,lp.service_date,p.confirmed_at,COALESCE(lp.receipt_expires_at,p.confirmed_at + interval '10 minutes'),
      COALESCE(lp.internal_count,CASE WHEN p.guest_type='internal' THEN 1 ELSE 0 END),
      COALESCE(lp.external_count,CASE WHEN p.guest_type='external' THEN 1 ELSE 0 END),p.amount_ore
    FROM lunch_purchases lp JOIN payments p ON p.id=lp.payment_id
    WHERE NOT EXISTS (SELECT 1 FROM lunch_tickets t WHERE t.purchase_id=lp.id)
  ) SELECT t.id AS "ticketId",t.purchase_id AS "purchaseId",t.service_date AS "serviceDate",t.valid_from AS "validFrom",t.valid_until AS "expiresAt",
    now() AS "serverTime",t.internal_count AS "internalCount",t.external_count AS "externalCount",t.amount_ore AS "amountOre",
    p.confirmed_at AS "paidAt",p.gateway AS "paymentGateway",o.name AS outlet,h.name AS hub,product.name AS "productName",
    CASE WHEN t.service_date=(now() AT TIME ZONE 'Europe/Copenhagen')::date THEN 'today' WHEN t.service_date>(now() AT TIME ZONE 'Europe/Copenhagen')::date THEN 'future' ELSE 'past' END AS category,
    CASE WHEN now() < t.valid_from THEN 'upcoming' WHEN now() >= t.valid_until OR t.service_date <> (now() AT TIME ZONE 'Europe/Copenhagen')::date THEN 'expired' ELSE 'active' END AS status
    FROM ticket_rows t JOIN lunch_purchases lp ON lp.id=t.purchase_id JOIN payments p ON p.id=lp.payment_id
    JOIN products product ON product.id=lp.product_id JOIN outlets o ON o.id=p.outlet_id JOIN hubs h ON h.id=o.hub_id
    WHERE p.user_id=$1 AND p.status='confirmed' ORDER BY t.service_date,t.id`, [user.id]);
  return rows.map((row) => ({...row, label:row.paymentGateway==='fake'?'Simuleret testbetaling':'Nets-testbetaling'}));
}
