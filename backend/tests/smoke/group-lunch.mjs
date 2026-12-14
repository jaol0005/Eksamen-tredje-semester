import {randomUUID} from 'node:crypto';
import pg from 'pg';
const db=new pg.Pool({connectionString:process.env.DATABASE_URL});const base='http://127.0.0.1:3000/api';const origin=process.env.WEB_ORIGIN;let cookie='',csrf='';
async function req(path,method='GET',body){const r=await fetch(base+path,{method,headers:{origin,...(cookie?{cookie,'x-csrf-token':csrf}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const t=await r.text();return {status:r.status,p:t?JSON.parse(t):null,c:r.headers.get('set-cookie')};}
function assert(x,m){if(!x)throw Error(m)}
try{
 const database=(await db.query('SELECT current_database() AS name')).rows[0].name;
 if (!database.startsWith('madkastellet_feedback_')) throw Error('Gruppetesten kræver en isoleret feedback-testdatabase.');
 if ((await req('/payment-config')).p?.gateway !== 'fake') throw Error('Gruppetesten kræver FakePaymentGateway.');
 const hubs=(await req('/hubs')).p;const outlet=hubs[0].outlets[0].id;const email=`group-${randomUUID()}@nordic.example`;const reg=await req('/auth/register','POST',{name:'Fiktiv Gruppe',email,password:'FictionalPassword42!',platform:'web',defaultHubId:hubs[0].id});assert(reg.status===201,'registrering');cookie=reg.c.split(';')[0];csrf=reg.p.csrfToken;
 const menu=(await req(`/lunch/menu?outletId=${outlet}`)).p;let input={outletId:outlet,productId:menu.items[0].id,method:'card'};
 const denied=await req('/lunch/purchases','POST',{...input,internalCount:1,externalCount:0});assert(denied.status===400,'intern pris uden verificering');
 let token;for(let i=0;i<30&&!token;i++){const inbox=await fetch('http://mail:8025/api/v1/messages?limit=50').then(x=>x.json());const msg=inbox.messages?.find(m=>m.To?.some(t=>t.Address===email));if(msg){const d=await fetch(`http://mail:8025/api/v1/message/${msg.ID}`).then(x=>x.json());token=d.Text?.match(/[?&]token=([\w-]+)/)?.[1];}if(!token)await new Promise(r=>setTimeout(r,200));}assert(token,'mail');assert((await req('/me/guest-type/email-verification/confirm','POST',{token})).status===200,'bekræftelse');
 for(const [internalCount,externalCount,amount] of [[1,0,3095],[1,2,15475],[0,2,12380]]){
  const body={...input,internalCount,externalCount};const [a,b]=await Promise.all([req('/lunch/purchases','POST',body),req('/lunch/purchases','POST',body)]);assert(a.p?.purchaseId===b.p?.purchaseId,'dobbelt køb');assert(a.p.amountOre===amount,'forkert total');const verified=await req(`/lunch/purchases/${a.p.purchaseId}/verify`,'POST');assert(verified.p?.status==='confirmed','verificering');assert(verified.p.internalCount===internalCount&&verified.p.externalCount===externalCount,'antal');const receipt=await req(`/lunch/purchases/${a.p.purchaseId}/receipt`);assert(receipt.status===200&&receipt.p.internalCount===internalCount&&receipt.p.externalCount===externalCount,'billet');
  const transaction=await db.query('SELECT internal_count,external_count FROM reporting.v_lunch_transactions WHERE transaction_id=$1',[a.p.paymentId]);assert(transaction.rows.length===1&&transaction.rows[0].internal_count===internalCount&&transaction.rows[0].external_count===externalCount,'analyse transaktion');
 }
 assert((await req('/lunch/purchases','POST',{...input,internalCount:2,externalCount:0})).status===400,'flere interne');assert((await req('/lunch/purchases','POST',{...input,internalCount:0,externalCount:0})).status===400,'nul personer');
 await db.query("UPDATE outlets SET lunch_close='00:00' WHERE id=$1",[outlet]);const closed=await req('/lunch/purchases','POST',{...input,internalCount:1,externalCount:0});assert(closed.status===409&&closed.p.code==='LUNCH_CLOSED','lukketid');console.log('PASS: gruppebeløb, kun eksterne, parallel idempotens, manipulation, rapportering og lukketid.');
} finally {await db.end()}
