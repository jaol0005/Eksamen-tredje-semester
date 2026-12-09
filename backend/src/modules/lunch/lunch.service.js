import { randomUUID } from 'node:crypto';
import { pool, withTransaction } from '../../db/index.js';
import { priceFor } from '../catalog/catalog.service.js';
import { paymentGateway } from '../../adapters/payment-gateway/index.js';
import { PaymentService } from '../payments/payment.service.js';
import { danishDate } from '../../lib/time.js';
import { config } from '../../config.js';

const paymentService = new PaymentService();
const checkoutCreation = new Map();

async function createExternalCheckout({ paymentId, purchaseId, amountOre, productName }) {
  if (checkoutCreation.has(paymentId)) return checkoutCreation.get(paymentId);
  const pending = (async () => {
    let external;
    try { external = await paymentGateway.createPayment({ reference: purchaseId, amountOre, productName }); }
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
  return { outlet: { id: outlets[0].id, name: outlets[0].name, hub: { id: outlets[0].hub_id, code: outlets[0].hub_code, name: outlets[0].hub_name } }, guestType: user.confirmed_guest_type, items };
}

export async function createPurchase(user, { outletId, productId, method = 'card' }) {
  if (method !== 'card') throw Object.assign(new Error('Denne betalingsmetode er ikke aktiveret i eksamensprojektet.'), { status: 400, code: 'PAYMENT_METHOD_UNAVAILABLE' });
  const purchaseId = randomUUID();
  const paymentId = randomUUID();
  const created = await withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [`${user.id}:${outletId}`]);
    const pending = await client.query(`SELECT lp.id AS "purchaseId",p.id AS "paymentId",p.amount_ore AS "amountOre",p.gateway_payment_id AS "gatewayPaymentId",p.checkout_url AS "checkoutUrl",p.gateway AS "paymentGateway",product.name AS "productName"
      FROM lunch_purchases lp JOIN payments p ON p.id=lp.payment_id JOIN products product ON product.id=lp.product_id
      WHERE p.user_id=$1 AND p.outlet_id=$2 AND p.purpose='lunch' AND p.status='pending'
      ORDER BY p.created_at DESC LIMIT 1`, [user.id,outletId]);
    if (pending.rows[0]) return { ...pending.rows[0], reused: true };
    const { rows: product } = await client.query("SELECT id,name FROM products WHERE id=$1 AND kind='lunch' AND active", [productId]);
    const { rows: outlet } = await client.query('SELECT id FROM outlets WHERE id=$1 AND active', [outletId]);
    if (!product[0] || !outlet[0]) throw Object.assign(new Error('Frokosten eller salgsstedet er ikke tilgængeligt.'), { status: 409, code: 'NOT_AVAILABLE' });
    const amountOre = await priceFor(productId, user.confirmed_guest_type, new Date(), client);
    await client.query(`INSERT INTO payments(id,user_id,outlet_id,purpose,guest_type,method,amount_ore,status,gateway,gateway_reference,source,is_test)
      VALUES($1,$2,$3,'lunch',$4,'card',$5,'pending',$6,$7,'app',true)`, [paymentId,user.id,outletId,user.confirmed_guest_type,amountOre,config.PAYMENT_GATEWAY === 'fake' ? 'fake' : 'nets_test',purchaseId]);
    await client.query('INSERT INTO lunch_purchases(id,payment_id,product_id,service_date) VALUES($1,$2,$3,$4)', [purchaseId,paymentId,productId,danishDate()]);
    return { purchaseId, paymentId, amountOre, productName: product[0].name, reused: false };
  });
  const canResumeExisting = typeof paymentGateway.hasPayment !== 'function' || paymentGateway.hasPayment(created.gatewayPaymentId);
  if (created.reused && created.checkoutUrl && canResumeExisting) return { ...created, status: 'pending' };
  const external = await createExternalCheckout({ paymentId:created.paymentId,purchaseId:created.purchaseId,amountOre:created.amountOre,productName:created.productName });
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
      p.created_at AS "createdAt",p.confirmed_at AS "confirmedAt",p.checkout_url AS "checkoutUrl",h.name AS hub,o.name AS outlet,product.name AS "productName",
      p.is_test AS "isTest",p.user_id
    FROM lunch_purchases lp JOIN payments p ON p.id=lp.payment_id JOIN outlets o ON o.id=p.outlet_id JOIN hubs h ON h.id=o.hub_id JOIN products product ON product.id=lp.product_id
    WHERE lp.id=$1`, [purchaseId]);
  const purchase = rows[0];
  if (!purchase || purchase.user_id !== user.id) throw Object.assign(new Error('Købet blev ikke fundet.'), { status: 404, code: 'NOT_FOUND' });
  const safePurchase = { ...purchase };
  delete safePurchase.user_id;
  return { ...safePurchase, canShowReceipt: purchase.status === 'confirmed' && purchase.serviceDate === danishDate() };
}

export async function listMine(user) {
  const { rows } = await pool.query(`SELECT lp.id AS "purchaseId",lp.service_date AS "serviceDate",p.status,p.failure_reason AS "failureReason",
      p.gateway AS "paymentGateway",p.amount_ore AS "amountOre",p.guest_type AS "guestType",p.method,p.method_simulated AS "methodSimulated",
      p.created_at AS "createdAt",p.confirmed_at AS "confirmedAt",p.checkout_url AS "checkoutUrl",h.name AS hub,o.name AS outlet,product.name AS "productName",
      p.is_test AS "isTest"
    FROM lunch_purchases lp JOIN payments p ON p.id=lp.payment_id JOIN outlets o ON o.id=p.outlet_id JOIN hubs h ON h.id=o.hub_id JOIN products product ON product.id=lp.product_id
    WHERE p.user_id=$1 ORDER BY p.created_at DESC`, [user.id]);
  return rows.map((row) => ({ ...row, canShowReceipt: row.status === 'confirmed' && row.serviceDate === danishDate(), isTest: true }));
}
