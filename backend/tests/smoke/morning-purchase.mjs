import { randomUUID } from 'node:crypto';
import { pool } from '../../src/db/index.js';
import { getAvailability } from '../../src/modules/lunch/lunch.service.js';
const base=process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3000/api';
const origin=process.env.WEB_ORIGIN ?? 'http://localhost:8080';
function check(condition,message){if(!condition)throw new Error(message);}
let cookie='',csrf='';
async function request(path,method='GET',body){
  const response=await fetch(`${base}${path}`,{method,headers:{origin,...(cookie?{cookie,'x-csrf-token':csrf}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const raw=await response.text();return {status:response.status,body:raw?JSON.parse(raw):null,cookie:response.headers.get('set-cookie')};
}
try {
  const name=(await pool.query('SELECT current_database() AS name')).rows[0].name;
  check(name.startsWith('madkastellet_morning_'),'Testen kræver en isoleret morgentestdatabase.');
  check((await request('/payment-config')).body?.gateway==='fake','Testen kræver FakePaymentGateway.');
  const hubs=(await request('/hubs')).body;const hub=hubs.find((item)=>item.code==='HUB1');const outlet=hub?.outlets[0]?.id;check(outlet,'Mangler HUB1/salgssted.');
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("UPDATE outlets SET lunch_open='11:00',lunch_close='13:30' WHERE id=$1",[outlet]);
    await client.query("INSERT INTO outlet_closures(outlet_id,service_date,reason) VALUES($1,'2026-12-14','test') ON CONFLICT(outlet_id,service_date) DO UPDATE SET reason='test'",[outlet]);
    for (const [instant,available] of [
      ['2026-12-10T23:00:00Z',true], ['2026-12-11T07:18:00Z',true],
      ['2026-12-11T09:59:59Z',true], ['2026-12-11T10:00:00Z',true],
      ['2026-12-11T12:29:59Z',true], ['2026-12-11T12:30:00Z',false],
    ]) {
      const days=await getAvailability(outlet,client,instant);
      check(days[0].date==='2026-12-11'&&days[0].available===available,`Forkert salgstid ved ${instant}`);
      check(new Date(days[0].valid_from).toISOString()==='2026-12-10T23:00:00.000Z','Billetstart er ikke lokal midnat.');
      check(new Date(days[0].service_from).toISOString()==='2026-12-11T10:00:00.000Z','Serveringstid er forkert.');
      check(new Date(days[0].valid_until).toISOString()==='2026-12-11T12:30:00.000Z','Billetslut ændrede sig.');
      check(!days.find((d)=>d.date==='2026-12-12').available,'Lørdag kan vælges.');
      check(!days.find((d)=>d.date==='2026-12-14').available,'Lukkedag kan vælges.');
      check(days.find((d)=>d.date==='2026-12-15').available,'Fremtidig hverdag er ikke tilgængelig.');
      check(days.length===8&&days[7].date==='2026-12-18','Perioden er ikke i dag plus syv kalenderdage.');
    }
    const summer=await getAvailability(outlet,client,'2027-03-29T06:18:00Z');
    check(summer[0].date==='2027-03-29'&&summer[0].available,'Morgenkøb fejler i sommertid.');
    check(new Date(summer[0].valid_from).toISOString()==='2027-03-28T22:00:00.000Z','Midnat er forkert i sommertid.');
    check(new Date(summer[0].service_from).toISOString()==='2027-03-29T09:00:00.000Z','Åbningstid er forkert i sommertid.');
    check(new Date(summer[0].valid_until).toISOString()==='2027-03-29T11:30:00.000Z','Lukketid er forkert i sommertid.');
  } finally {await client.query('ROLLBACK');client.release();}
  // The actual API test requires running in the morning, with normal test outlet hours.
  const registration=await request('/auth/register','POST',{email:`morning-${randomUUID()}@example.test`,password:`Morning-${randomUUID()}!`,name:'Fiktiv morgentest',defaultHubId:hub.id,platform:'web'});
  check(registration.status===201,'Registrering fejlede.');cookie=registration.cookie?.split(';')[0];csrf=registration.body.csrfToken;
  const days=(await request(`/lunch/availability?outletId=${outlet}`)).body;const today=days[0];
  check(today.available&&Date.now()<Date.parse(today.service_from),'API-testen skal køres før åbning på en hverdag.');
  const menu=(await request(`/lunch/menu?outletId=${outlet}`)).body;
  const started=await request('/lunch/purchases','POST',{outletId:outlet,productId:menu.items[0].id,method:'card',internalCount:0,externalCount:1,serviceDates:[today.date],requestKey:randomUUID()});
  check(started.status===201&&started.body.amountOre===6190,'Dagens frokost kunne ikke købes før åbning.');
  const verified=await request(`/lunch/purchases/${started.body.purchaseId}/verify`,'POST');check(verified.body?.status==='confirmed','Fake-betaling blev ikke bekræftet.');
  const tickets=(await request('/lunch/tickets/mine')).body;const ticket=tickets.find((item)=>item.purchaseId===started.body.purchaseId);
  check(ticket?.status==='active','Betalt morgenbillet er ikke aktiv.');
  const details=await request(`/lunch/tickets/${ticket.ticketId}`);check(details.body?.status==='active'&&details.body.theme?.date===today.date,'Morgenbilletten mangler aktivt tema.');
  // Change only this test ticket to exercise future and expired states.
  await pool.query("UPDATE lunch_tickets SET service_date=(now() AT TIME ZONE 'Europe/Copenhagen')::date + 1,valid_from=now()+interval '1 minute',valid_until=now()+interval '2 minutes' WHERE id=$1",[ticket.ticketId]);
  const future=await request(`/lunch/tickets/${ticket.ticketId}`);check(future.body?.status==='upcoming'&&!future.body.theme,'Fremtidig billet er aktiv for tidligt.');
  await pool.query("UPDATE lunch_tickets SET service_date=(now() AT TIME ZONE 'Europe/Copenhagen')::date,valid_from=now()-interval '2 minutes',valid_until=now()+interval '1 minute' WHERE id=$1",[ticket.ticketId]);
  await pool.query("UPDATE lunch_tickets SET valid_until=now()-interval '1 minute' WHERE id=$1",[ticket.ticketId]);
  const expired=await request(`/lunch/tickets/${ticket.ticketId}`);check(expired.body?.status==='expired'&&!expired.body.theme,'Billet eller tema er aktivt efter lukning.');
  console.log('PASS: lokale tidsgrænser, lukkedage, syv dage frem, morgenkøb samt aktiv, fremtidig og udløbet billet.');
} finally {await pool.end();}
