import {randomUUID} from 'node:crypto';
import pg from 'pg';
const db=new pg.Pool({connectionString:process.env.DATABASE_URL});const base='http://127.0.0.1:3000/api';const origin=process.env.WEB_ORIGIN;let cookie='',csrf='';
async function req(path,method='GET',body){const r=await fetch(base+path,{method,headers:{origin,...(cookie?{cookie,'x-csrf-token':csrf}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const t=await r.text();return {status:r.status,p:t?JSON.parse(t):null,c:r.headers.get('set-cookie')};}
function assert(x,m){if(!x)throw Error(m)}
try {
 const name=(await db.query('SELECT current_database() AS name')).rows[0].name;
 assert(name.startsWith('madkastellet_preorder_'),'Kræver isoleret testdatabase');assert((await req('/payment-config')).p?.gateway==='fake','Kræver fake gateway');
 const hubs=(await req('/hubs')).p;const outlet=hubs[0].outlets[0].id;const email=`preorder-${randomUUID()}@nordic.example`;
 const reg=await req('/auth/register','POST',{name:'Fiktiv Test',email,password:'FictionalPassword42!',platform:'web',defaultHubId:hubs[0].id});assert(reg.status===201,'registrering');cookie=reg.c.split(';')[0];csrf=reg.p.csrfToken;
 const menu=(await req(`/lunch/menu?outletId=${outlet}`)).p;const all=(await req(`/lunch/availability?outletId=${outlet}`)).p;assert(all.length===8,'periode på i dag plus syv kalenderdage');const future=all.slice(1).filter(d=>d.available).map(d=>d.date);assert(future.length>=3,'fremtidige hverdage');const dates=future.slice(0,3);
 let token;for(let i=0;i<30&&!token;i++){const inbox=await fetch('http://mail:8025/api/v1/messages?limit=50').then(x=>x.json());const msg=inbox.messages?.find(m=>m.To?.some(t=>t.Address===email));if(msg){const d=await fetch(`http://mail:8025/api/v1/message/${msg.ID}`).then(x=>x.json());token=d.Text?.match(/[?&]token=([\w-]+)/)?.[1];}if(!token)await new Promise(r=>setTimeout(r,200));}assert(token,'mail');assert((await req('/me/guest-type/email-verification/confirm','POST',{token})).status===200,'bekræftelse');
 const input={outletId:outlet,productId:menu.items[0].id,method:'card',internalCount:1,externalCount:1,serviceDates:dates,requestKey:randomUUID()};
 for(const invalid of [['2000-01-01'],['2099-01-01'],[dates[0],dates[0]],all.filter(d=>!d.available&&d.date!==all[0].date).slice(0,1).map(d=>d.date)])if(invalid.length)assert((await req('/lunch/purchases','POST',{...input,serviceDates:invalid})).status===400,'ugyldig dato blev accepteret');
 assert((await req('/lunch/purchases','POST',{...input,amountOre:1})).status===400,'prismanipulation');
 const [a,b]=await Promise.all([req('/lunch/purchases','POST',input),req('/lunch/purchases','POST',input)]);assert(a.p?.purchaseId&&a.p.purchaseId===b.p?.purchaseId,'dobbelt betaling');assert(a.p.amountOre===27855,'samlet pris');
 assert((await req('/lunch/tickets/mine')).p.length===0,'billetter før verificering');
 const v=await req(`/lunch/purchases/${a.p.purchaseId}/verify`,'POST');assert(v.status===200&&v.p.status==='confirmed','verificering');await req(`/lunch/purchases/${a.p.purchaseId}/verify`,'POST');
 const retried=await req('/lunch/purchases','POST',input);assert(retried.p.purchaseId===a.p.purchaseId&&retried.p.status==='confirmed','gentaget forsøg efter betaling');
 const tickets=(await req('/lunch/tickets/mine')).p;assert(tickets.length===3&&tickets.every(t=>t.status==='upcoming'&&t.amountOre===9285),'separate kommende billetter');
 for(const t of tickets){const result=await req(`/lunch/tickets/${t.ticketId}`);assert(result.status===200&&result.p.status==='upcoming'&&!result.p.theme,'fremtidig billet er aktiv');}
 const report=await db.query(`SELECT sum(quantity)::int AS quantity,sum(amount_ore)::int AS amount FROM reporting.v_sales WHERE source='App' AND sales_date=ANY($1::date[]) AND amount_ore IN (3095,6190)`,[dates]);assert(report.rows[0].quantity>=6&&report.rows[0].amount>=27855,'rapportering');

 const conflict=await req('/lunch/purchases','POST',{...input,serviceDates:dates.slice(0,1)});assert(conflict.status===409,'idempotensnøgle med ændrede datoer');
 const futureOnly=await req('/lunch/purchases','POST',{...input,serviceDates:[dates[0]],requestKey:randomUUID()});assert(futureOnly.p?.amountOre===9285,'én fremtidig dato');await req(`/lunch/purchases/${futureOnly.p.purchaseId}/verify`,'POST');
 const allAvailable=await req('/lunch/purchases','POST',{...input,serviceDates:future,requestKey:randomUUID()});assert(allAvailable.p?.amountOre===9285*future.length,'alle tilgængelige dage');await req(`/lunch/purchases/${allAvailable.p.purchaseId}/verify`,'POST');
 const ticket=tickets[0];await db.query(`UPDATE lunch_tickets SET service_date=(now() AT TIME ZONE 'Europe/Copenhagen')::date, valid_from=now()-interval '1 minute',valid_until=now()+interval '1 minute' WHERE id=$1`,[ticket.ticketId]);
 const active=await req(`/lunch/tickets/${ticket.ticketId}`);assert(active.p.status==='active'&&active.p.theme?.date===active.p.serviceDate,'aktiv billet og datoens tema');
 await db.query(`UPDATE lunch_tickets SET valid_until=now()-interval '1 second' WHERE id=$1`,[ticket.ticketId]);const expired=await req(`/lunch/tickets/${ticket.ticketId}`);assert(expired.p.status==='expired'&&!expired.p.theme,'udløbet billet og intet aktivt tema');
 const closedDate=future[future.length-1];await db.query('INSERT INTO outlet_closures(outlet_id,service_date,reason) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[outlet,closedDate,'isolated test']);
 const closedList=(await req(`/lunch/availability?outletId=${outlet}`)).p;assert(closedList.find(day=>day.date===closedDate)?.available===false,'konfigureret lukkedag');assert((await req('/lunch/purchases','POST',{...input,serviceDates:[closedDate],requestKey:randomUUID()})).status===400,'køb på lukkedag');
 console.log('PASS: datoer, prisvalidering, samlet betaling, idempotens, én/flere/alle dage, lukning, aktive og udløbne billetter samt rapportering.');
} finally {await db.end()}
