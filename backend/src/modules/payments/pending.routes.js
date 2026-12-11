import {Router} from 'express';
import {z} from 'zod';
import {authenticate,requireRole,requireMutationProtection} from '../../middleware/auth.js';
import {pool} from '../../db/index.js';
import {paymentGateway} from '../../adapters/payment-gateway/index.js';
import {withPaymentLock} from './payment.service.js';
const router=Router();
const safeError=()=>Object.assign(new Error('Betalingen kunne ikke afklares sikkert. Prøv igen, eller fortsæt den eksisterende betaling.'),{status:409,code:'PAYMENT_UNCERTAIN'});
export async function resolvePendingCancellation(gateway,p){
  let remote;try{remote=await gateway.getPayment(p.gateway_payment_id)}catch{throw safeError()}
  const matches=r=>r.gatewayPaymentId===p.gateway_payment_id&&r.reference===p.gateway_reference&&r.amountOre===p.amount_ore&&r.currency==='DKK';
  if(!matches(remote)||(remote.chargedAmountOre??0)>0)throw safeError();
  let reason=['declined','cancelled','expired'].includes(remote.status)?remote.status:null;
  if(!reason){
   if(remote.status==='charged'||(remote.chargedAmountOre??0)>0)throw safeError();
   let terminated=false;try{if(remote.status==='pending'){await gateway.terminate(p.gateway_payment_id);terminated=true}else if(remote.status==='reserved')await gateway.cancelReservation(p.gateway_payment_id,p.amount_ore,`cancel-${p.id}`);else throw safeError();remote=await gateway.getPayment(p.gateway_payment_id)}catch{throw safeError()}
   if(!matches(remote)||(remote.chargedAmountOre??0)>0)throw safeError();
   if(remote.status==='cancelled')reason='cancelled';else if(terminated&&remote.status==='pending'&&(remote.reservedAmountOre??0)===0)reason='cancelled';else throw safeError();
  }
  return reason;
}
router.get('/payments/pending',authenticate,requireRole('guest'),async(req,res)=>{
 const {rows}=await pool.query(`SELECT p.id AS "paymentId",p.gateway,p.amount_ore AS "amountOre",p.checkout_url AS "checkoutUrl",lp.id AS "purchaseId",CASE WHEN lp.id IS NULL THEN tor.id ELSE NULL END AS "orderId" FROM payments p LEFT JOIN lunch_purchases lp ON lp.payment_id=p.id LEFT JOIN takeaway_orders tor ON tor.payment_id=p.id WHERE p.user_id=$1 AND p.status='pending' ORDER BY p.created_at DESC`,[req.auth.user.id]);res.set('Cache-Control','no-store');return res.json(rows);
});
router.post('/payments/:id/cancel',authenticate,requireRole('guest'),requireMutationProtection,async(req,res)=>{
 if(!z.string().uuid().safeParse(req.params.id).success)return res.status(400).json({code:'INVALID_REQUEST',message:'Ugyldig betaling.'});
 const result=await withPaymentLock(req.params.id,async()=>{
  const {rows}=await pool.query('SELECT * FROM payments WHERE id=$1 AND user_id=$2',[req.params.id,req.auth.user.id]);const p=rows[0];if(!p)throw Object.assign(new Error('Betalingen blev ikke fundet.'),{status:404,code:'NOT_FOUND'});if(p.status!=='pending')return {status:p.status,reason:p.failure_reason};
  if(!p.gateway_payment_id||p.gateway!==(process.env.PAYMENT_GATEWAY??'fake'))throw safeError();
  const reason=await resolvePendingCancellation(paymentGateway,p);
  const updated=await pool.query("UPDATE payments SET status='failed',failure_reason=$2,failed_at=now() WHERE id=$1 AND status='pending' RETURNING status,failure_reason",[p.id,reason]);return {status:updated.rows[0]?.status??'failed',reason};
 });return res.json(result);
});
export default router;
