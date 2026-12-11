import {randomUUID} from 'node:crypto';
import {pool} from '../../src/db/index.js';
import {FakePaymentGateway} from '../../src/adapters/payment-gateway/FakePaymentGateway.js';
import {PaymentService} from '../../src/modules/payments/payment.service.js';
function ok(v,m){if(!v)throw Error(m)}
try {
 ok((await pool.query('select current_database() name')).rows[0].name.startsWith('madkastellet_takeaway_'),'Kræver isoleret database');
 const user=(await pool.query("SELECT id FROM users WHERE role='guest' LIMIT 1")).rows[0]; const hub=(await pool.query('SELECT hub_id FROM takeaway_settings LIMIT 1')).rows[0];
 for(const outcome of ['pending','declined','approved']){
  const gateway=new FakePaymentGateway({nextOutcome:outcome});const id=randomUUID(),pid=randomUUID();const remote=await gateway.createPayment({reference:id,amountOre:6500,purpose:'takeaway'});
  await pool.query("INSERT INTO payments(id,user_id,purpose,guest_type,method,amount_ore,status,gateway,gateway_reference,source,is_test,gateway_payment_id) VALUES($1,$2,'takeaway','external','card',6500,'pending','fake',$3,'app',true,$4)",[pid,user.id,id,remote.gatewayPaymentId]);
  await pool.query("INSERT INTO takeaway_orders(id,payment_id,user_id,hub_id,order_number,dish,quantity,unit_price_ore,amount_ore,pickup_at) VALUES($1,$2,$3,$4,$5,'Fiktiv ret',1,6500,6500,now()+interval '1 day')",[id,pid,user.id,hub.hub_id,`T-${id.slice(0,8)}`]);
  const service=new PaymentService({gateway,onConfirmed:async(p,client)=>{await client.query("UPDATE takeaway_orders SET status='paid' WHERE payment_id=$1",[p.id]);}});await service.verifyByTakeawayId(id);await service.verifyByTakeawayId(id);
  const {rows:[result]}=await pool.query('SELECT p.status AS payment,o.status AS ord FROM payments p JOIN takeaway_orders o ON o.payment_id=p.id WHERE o.id=$1',[id]);
  ok(result.payment===({pending:'pending',declined:'failed',approved:'confirmed'})[outcome],`Forkert betaling ${outcome}`);ok(result.ord===(outcome==='approved'?'paid':'pending'),`Forkert ordrebekræftelse ${outcome}`);
 }
 console.log('PASS takeaway: afvist, afventende, godkendt og gentagen verificering');
} finally {await pool.end()}
