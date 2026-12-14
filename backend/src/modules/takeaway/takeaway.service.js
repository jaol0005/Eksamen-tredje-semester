import {randomUUID} from 'node:crypto';
import {pool,withTransaction} from '../../db/index.js';
import {paymentGateway} from '../../adapters/payment-gateway/index.js';
import {PaymentService} from '../payments/payment.service.js';
import {config} from '../../config.js';
import {dailyTheme} from '../../lib/daily-theme.js';
const createInFlight=new Map();
const service=new PaymentService({onConfirmed:async(payment,client)=>{await client.query("UPDATE takeaway_orders SET status='paid',updated_at=now() WHERE payment_id=$1 AND status='pending'",[payment.id]);}});
export async function menus(){const {rows}=await pool.query(`SELECT h.id AS "hubId",h.code,h.name AS hub,s.dish,s.description,s.unit_price_ore AS "unitPriceOre" FROM takeaway_settings s JOIN hubs h ON h.id=s.hub_id WHERE h.active AND s.active ORDER BY h.code`);return rows;}
export async function slots(hubId,client=pool){const {rows}=await client.query(`SELECT ((d.day::date + s.pickup_start + make_interval(mins=>n*s.slot_minutes)) AT TIME ZONE 'Europe/Copenhagen') AS "pickupAt"
 FROM takeaway_settings s JOIN hubs h ON h.id=s.hub_id AND h.active CROSS JOIN LATERAL generate_series((now() AT TIME ZONE 'Europe/Copenhagen')::date,(now() AT TIME ZONE 'Europe/Copenhagen')::date+7,interval '1 day') d(day)
 CROSS JOIN LATERAL generate_series(0,ceil(extract(epoch FROM (s.pickup_end-s.pickup_start))/60/s.slot_minutes)::int-1) n
 WHERE s.hub_id=$1 AND s.active AND extract(isodow FROM d.day)<6
 AND ((d.day::date + s.pickup_start + make_interval(mins=>n*s.slot_minutes)) AT TIME ZONE 'Europe/Copenhagen') > now()+make_interval(mins=>s.cutoff_minutes)
 ORDER BY 1`,[hubId]);return rows;}
export async function getOrder(user,id){
 const {rows}=await pool.query(`SELECT o.id AS "orderId",o.order_number AS "orderNumber",o.hub_id AS "hubId",h.name AS hub,o.dish,o.quantity,o.unit_price_ore AS "unitPriceOre",o.amount_ore AS "amountOre",o.pickup_at AS "pickupAt",o.created_at AS "createdAt",p.status AS "paymentStatus",p.failure_reason AS "failureReason",p.gateway AS "paymentGateway",p.checkout_url AS "checkoutUrl",CASE WHEN p.status='failed' THEN 'failed' ELSE o.status END AS "orderStatus",to_char(o.pickup_at AT TIME ZONE 'Europe/Copenhagen','YYYY-MM-DD') AS "pickupDate",now() AS "serverTime",CASE WHEN p.status<>'confirmed' THEN 'unpaid' WHEN o.status='collected' THEN 'collected' WHEN o.status NOT IN ('paid','ready') THEN 'unpaid' WHEN (o.pickup_at AT TIME ZONE 'Europe/Copenhagen')::date > (now() AT TIME ZONE 'Europe/Copenhagen')::date THEN 'upcoming' WHEN (o.pickup_at AT TIME ZONE 'Europe/Copenhagen')::date < (now() AT TIME ZONE 'Europe/Copenhagen')::date THEN 'past' ELSE 'active' END AS "visualStatus" FROM takeaway_orders o JOIN payments p ON p.id=o.payment_id JOIN hubs h ON h.id=o.hub_id WHERE o.id=$1 AND o.user_id=$2`,[id,user.id]);
 if(!rows[0])throw Object.assign(new Error('Bestillingen blev ikke fundet.'),{status:404,code:'NOT_FOUND'});const order=rows[0];return {...order,...(order.visualStatus==='active'?{theme:dailyTheme(order.pickupDate)}:{})};
}
export async function mine(user){const {rows}=await pool.query('SELECT id FROM takeaway_orders WHERE user_id=$1 ORDER BY created_at DESC',[user.id]);return Promise.all(rows.map(row=>getOrder(user,row.id)));}
export async function createOrder(user,{hubId,quantity,pickupAt,requestKey,webOrigin=config.PUBLIC_WEB_URL}){
 const id=randomUUID(),paymentId=randomUUID();const created=await withTransaction(async(client)=>{
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`takeaway:${user.id}`]);
  const old=await client.query(`SELECT o.id,o.hub_id,o.quantity,o.pickup_at,p.status,p.gateway_payment_id,p.checkout_url,p.amount_ore,p.gateway FROM takeaway_orders o JOIN payments p ON p.id=o.payment_id WHERE o.user_id=$1 AND (p.request_key=$2 OR p.status='pending') ORDER BY (p.request_key=$2) DESC LIMIT 1`,[user.id,requestKey]);
  if(old.rows[0]){const r=old.rows[0];if(r.hub_id!==hubId||r.quantity!==quantity||new Date(r.pickup_at).getTime()!==Date.parse(pickupAt))throw Object.assign(new Error('Afslut den eksisterende betalingsbestilling før du ændrer den.'),{status:409,code:'PAYMENT_PENDING'});return {...r,reused:true};}
  const settings=await client.query('SELECT * FROM takeaway_settings WHERE hub_id=$1 AND active',[hubId]);if(!settings.rows[0])throw Object.assign(new Error('Takeaway er ikke tilgængelig.'),{status:404,code:'NOT_FOUND'});
  const available=await slots(hubId,client);if(!available.some((slot)=>new Date(slot.pickupAt).getTime()===Date.parse(pickupAt)))throw Object.assign(new Error('Afhentningstiden er ikke tilgængelig.'),{status:400,code:'INVALID_PICKUP'});
  const s=settings.rows[0],amount=quantity*s.unit_price_ore;
  await client.query(`INSERT INTO payments(id,user_id,outlet_id,purpose,guest_type,method,amount_ore,status,gateway,gateway_reference,source,is_test,request_key) VALUES($1,$2,NULL,'takeaway',$3,'card',$4,'pending',$5,$6,'app',true,$7)`,[paymentId,user.id,user.confirmed_guest_type,amount,config.PAYMENT_GATEWAY==='fake'?'fake':'nets_test',id,requestKey]);
  await client.query(`INSERT INTO takeaway_orders(id,payment_id,user_id,hub_id,order_number,dish,quantity,unit_price_ore,amount_ore,pickup_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[id,paymentId,user.id,hubId,`T-${id.slice(0,8).toUpperCase()}`,s.dish,quantity,s.unit_price_ore,amount,pickupAt]);return {id,payment_id:paymentId,amount_ore:amount,reused:false};
 });
 if(created.reused&&created.status!=='pending')return {orderId:created.id,status:created.status,reused:true};
 if(created.reused&&created.checkout_url&&(typeof paymentGateway.hasPayment!=='function'||paymentGateway.hasPayment(created.gateway_payment_id)))return {orderId:created.id,status:'pending',paymentGateway:created.gateway,checkoutUrl:created.checkout_url,reused:true};
 if(!createInFlight.has(created.id))createInFlight.set(created.id,(async()=>{const p=await paymentGateway.createPayment({reference:created.id,amountOre:created.amount_ore,purpose:'takeaway',webOrigin});await pool.query('UPDATE payments SET gateway_payment_id=$2,checkout_url=$3 WHERE id=$1 AND status=\'pending\'',[created.payment_id??(await pool.query('SELECT payment_id FROM takeaway_orders WHERE id=$1',[created.id])).rows[0].payment_id,p.gatewayPaymentId,p.checkoutUrl]);return p;})());
 try{const p=await createInFlight.get(created.id);return {orderId:created.id,status:'pending',paymentGateway:p.gateway,checkoutUrl:p.checkoutUrl,reused:created.reused};}finally{createInFlight.delete(created.id);}
}
export async function verify(user,id){await getOrder(user,id);await service.verifyByTakeawayId(id);return getOrder(user,id);}
export async function verifyTakeawayPayment(id){return service.verifyByTakeawayId(id);}
