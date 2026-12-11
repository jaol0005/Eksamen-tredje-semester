import { createHash, randomUUID } from 'node:crypto';

const baseUrl = process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3000/api';
const origin = process.env.WEB_ORIGIN ?? 'http://localhost:8080';
const email = `smoke-${randomUUID()}@example.test`;
const password = `Smoke-${randomUUID()}-only`;
let userId;
const userIds = [];
let purchaseId;
let paymentId;
let sessionCookie;
let csrfToken;
let lastRequest = 'start';
const { Pool } = await import('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function request(path, { method = 'GET', body, authenticated = false } = {}) {
  lastRequest = `${method} ${path}`;
  const headers = { origin, ...(body ? { 'content-type': 'application/json' } : {}), ...(authenticated ? { cookie: sessionCookie, 'x-csrf-token': csrfToken } : {}) };
  const response = await fetch(`${baseUrl}${path}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
  const raw = response.status === 204 ? '' : await response.text();
  let payload = null;
  if (raw) { try { payload = JSON.parse(raw); } catch { throw new Error(`${lastRequest} returnerede ikke JSON (${response.status}).`); } }
  return { response, payload };
}

try {
  const paymentConfig = await request('/payment-config');
  if (paymentConfig.payload?.gateway !== 'fake') throw new Error('Smoke-testen kræver FakePaymentGateway og kan ikke køre mod Nets.');
  const hubsResult = await request('/hubs');
  if (!hubsResult.response.ok || !hubsResult.payload[0]) throw new Error('GET /hubs fejlede.');
  const hubId = hubsResult.payload[0].id;
  const register = await request('/auth/register', { method: 'POST', body: { email, password, name: 'Fase 1 smoke test', defaultHubId: hubId, platform: 'web' } });
  if (register.response.status !== 201) throw new Error(`POST /auth/register svarede ${register.response.status}: ${register.payload?.message}`);
  userId = register.payload.user.id;
  userIds.push(userId);
  csrfToken = register.payload.csrfToken;
  sessionCookie = register.response.headers.get('set-cookie')?.split(';')[0];
  if (!sessionCookie || !csrfToken) throw new Error('Websession eller CSRF-token mangler.');

  const outlets = await request(`/outlets?hubId=${hubId}`, { authenticated: true });
  if (!outlets.response.ok || !outlets.payload[0]) throw new Error('GET /outlets fejlede.');
  const menu = await request(`/lunch/menu?outletId=${outlets.payload[0].id}`, { authenticated: true });
  if (!menu.response.ok || !menu.payload.items[0]) throw new Error('GET /lunch/menu fejlede.');
  if (menu.payload.items[0].amountOre !== 6190 || register.payload.user.verificationStatus !== 'external') throw new Error('Ukendt domæne fik ikke ekstern gæstetype og pris.');
  const purchaseInput = { outletId: outlets.payload[0].id, productId: menu.payload.items[0].id, method: 'card' };
  const [started, duplicate] = await Promise.all([
    request('/lunch/purchases', { method: 'POST', authenticated: true, body: purchaseInput }),
    request('/lunch/purchases', { method: 'POST', authenticated: true, body: purchaseInput }),
  ]);
  if (![200, 201].includes(started.response.status)) throw new Error(`POST /lunch/purchases svarede ${started.response.status}: ${started.payload?.message}`);
  if (duplicate.payload?.purchaseId !== started.payload.purchaseId) throw new Error('Samtidige køb oprettede mere end én afventende frokostbetaling.');
  purchaseId = started.payload.purchaseId;
  paymentId = started.payload.paymentId;
  if (started.payload.paymentGateway !== 'fake') throw new Error('Smoke-testen skal bruge FakePaymentGateway.');

  const verified = await request(`/lunch/purchases/${purchaseId}/verify`, { method: 'POST', authenticated: true });
  if (verified.response.status !== 200 || verified.payload.status !== 'confirmed') throw new Error('Backend verificerede ikke Fake-betalingen.');
  const purchase = await request(`/lunch/purchases/${purchaseId}`, { authenticated: true });
  const mine = await request('/lunch/purchases/mine', { authenticated: true });
  if (!mine.payload.some((item) => item.purchaseId === purchaseId && item.canShowReceipt)) throw new Error('Dagens bekræftede køb blev ikke markeret som visbart i købshistorikken.');
  const receipt = await request(`/lunch/purchases/${purchaseId}/receipt`, { authenticated: true });
  if (receipt.response.status !== 200 || receipt.payload.label !== 'Simuleret testbetaling' || receipt.payload.amountOre !== purchase.payload.amountOre || !Array.isArray(receipt.payload.theme?.colors)) throw new Error(`Receipt blev ikke kun vist efter verificering med korrekt beløb (${receipt.response.status}); purchase=${JSON.stringify(purchase.payload)} receipt=${JSON.stringify(receipt.payload)}`);
  if (Date.parse(receipt.payload.expiresAt)<=Date.parse(receipt.payload.paidAt)) throw new Error('Billetten er allerede udløbet.');
  const reloaded = await request(`/lunch/purchases/${purchaseId}/receipt`, { authenticated:true });
  if (reloaded.payload.expiresAt!==receipt.payload.expiresAt) throw new Error('Genindlæsning ændrede billettens udløbstid.');
  const firstLogout = await request('/auth/logout', { method:'POST', authenticated:true });
  if (firstLogout.response.status !== 204) throw new Error('Logout før genlogin fejlede.');
  const relogin = await request('/auth/login', { method:'POST', body:{ email,password,platform:'web' } });
  if (relogin.response.status !== 200) throw new Error('Genlogin til billettest fejlede.');
  sessionCookie=relogin.response.headers.get('set-cookie')?.split(';')[0]; csrfToken=relogin.payload.csrfToken;
  const afterLogin = await request(`/lunch/purchases/${purchaseId}/receipt`, { authenticated:true });
  if (afterLogin.response.status !== 200 || afterLogin.payload.expiresAt!==receipt.payload.expiresAt) throw new Error('Nyt login ændrede billettens udløbstid.');
  await pool.query("UPDATE payments SET gateway='nets_test' WHERE id=$1", [paymentId]);
  const netsReceipt = await request(`/lunch/purchases/${purchaseId}/receipt`, { authenticated:true });
  if (netsReceipt.response.status!==200 || netsReceipt.payload.label!=='Nets-testbetaling' || netsReceipt.payload.expiresAt!==receipt.payload.expiresAt) throw new Error('Nets-billet bruger ikke samme udløbstid.');
  await pool.query("UPDATE lunch_purchases SET receipt_expires_at=now()-interval '1 minute' WHERE id=$1", [purchaseId]);
  const netsExpired = await request(`/lunch/purchases/${purchaseId}/receipt`, { authenticated:true });
  if (netsExpired.response.status!==410) throw new Error('Udløbet Nets-billet blev vist som gyldig.');
  await pool.query("UPDATE payments SET gateway='fake',confirmed_at=$2 WHERE id=$1", [paymentId,receipt.payload.paidAt]);
  await pool.query("UPDATE lunch_purchases SET receipt_expires_at=$2 WHERE id=$1", [purchaseId,receipt.payload.expiresAt]);
  await pool.query("UPDATE payments SET status='pending',failure_reason=NULL,confirmed_at=NULL WHERE id=$1", [paymentId]);
  const pendingReceipt = await request(`/lunch/purchases/${purchaseId}/receipt`, { authenticated: true });
  if (pendingReceipt.response.status !== 409) throw new Error('Pending betaling fik en gyldig receipt.');
  await pool.query("UPDATE payments SET status='failed',failure_reason='declined',confirmed_at=NULL WHERE id=$1", [paymentId]);
  const failedReceipt = await request(`/lunch/purchases/${purchaseId}/receipt`, { authenticated: true });
  if (failedReceipt.response.status !== 409) throw new Error('Afvist betaling fik en gyldig receipt.');
  await pool.query("UPDATE payments SET status='confirmed',failure_reason=NULL,confirmed_at=now()-interval '11 minutes' WHERE id=$1", [paymentId]);
  await pool.query("UPDATE lunch_purchases SET receipt_expires_at=now()-interval '1 minute' WHERE id=$1", [purchaseId]);
  const expiredReceipt = await request(`/lunch/purchases/${purchaseId}/receipt`, { authenticated: true });
  if (expiredReceipt.response.status !== 410) throw new Error('Udløbet betaling fik en gyldig receipt.');
  const expiredMine = await request('/lunch/purchases/mine', { authenticated: true });
  if (expiredMine.payload.find((item) => item.purchaseId === purchaseId)?.canShowReceipt !== false) throw new Error('Udløbet køb blev fortsat markeret som visbart i købshistorikken.');
  await pool.query("UPDATE payments SET confirmed_at=now() WHERE id=$1", [paymentId]);
  const report = await pool.query(`SELECT source,is_test,sales_type,amount_ore,sales_date FROM reporting.v_sales
    WHERE source='App' AND is_test=true AND sales_type='lunch' AND amount_ore=$1 AND sales_date=$2`, [purchase.payload.amountOre,purchase.payload.serviceDate]);
  if (!report.rowCount) throw new Error('Den verificerede appbetaling mangler i reporting.v_sales.');
  const permissions = await pool.query(`SELECT has_table_privilege('tableau_reader','reporting.v_sales','SELECT') AS can_read_report,
      has_table_privilege('tableau_reader','public.users','SELECT') AS can_read_users`);
  if (!permissions.rows[0].can_read_report || permissions.rows[0].can_read_users) throw new Error('tableau_reader har ikke de forventede read-only-rettigheder.');
  const forbidden = await request('/admin/users', { authenticated: true });
  if (forbidden.response.status !== 403) throw new Error('Gæsterollen fik adgang til administrations-API’et.');
  const declared = await request('/me', { method: 'PATCH', authenticated: true, body: { declaredGuestType: 'internal' } });
  if (declared.response.status !== 200) throw new Error('Profilens erklærede gæstetype kunne ikke gemmes.');
  const guessedType = await request('/me', { method: 'PATCH', authenticated: true, body: { confirmedGuestType: 'internal' } });
  if (guessedType.response.status !== 400) throw new Error('Gæsten kunne selv ændre den bekræftede gæstetype.');
  const guessedPrice = await request('/lunch/purchases', { method: 'POST', authenticated: true, body: { ...purchaseInput, amountOre: 1, guestType: 'internal' } });
  if (guessedPrice.response.status !== 400) throw new Error('Købsendpointet accepterede klientens gæstetype eller pris.');
  const rejectedDomain = await request('/me/guest-type/email-verification', { method: 'POST', authenticated: true, body: { email: `worker-${randomUUID()}@invalid.example` } });
  if (rejectedDomain.response.status !== 422) throw new Error('Et e-maildomæne uden aktiv lejer blev accepteret.');
  const workEmail = `employee-${randomUUID()}@madkastellet-demo.dk`;
  const requested = await request('/me/guest-type/email-verification', { method: 'POST', authenticated: true, body: { email: workEmail } });
  if (requested.response.status !== 202) throw new Error(`Mailbekræftelse svarede ${requested.response.status}: ${requested.payload?.message}`);
  const limitedResend = await request('/me/guest-type/email-verification', { method: 'POST', authenticated: true, body: { email: workEmail } });
  if (limitedResend.response.status !== 429) throw new Error('Gensendelsesbegrænsningen blev ikke håndhævet.');
  async function mailTokenFor(recipient) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const inbox = await fetch('http://mail:8025/api/v1/messages?limit=50').then((r) => r.json());
      const message = (inbox.messages ?? []).find((item) => (item.To ?? []).some((to) => to.Address === recipient));
      if (!message) continue;
      const details = await fetch(`http://mail:8025/api/v1/message/${encodeURIComponent(message.ID)}`).then((r) => r.json());
      const body = `${details.Text ?? ''}\n${details.HTML ?? ''}`;
      const found = body.match(/[?&]token=([A-Za-z0-9_-]+)/)?.[1];
      if (found) return found;
    }
    return null;
  }
  const token = await mailTokenFor(workEmail);
  if (!token) throw new Error('Mailpit modtog ikke et verificeringslink med engangstoken.');
  const tokenInDatabase = await pool.query('SELECT 1 FROM email_verifications WHERE token_hash=$1', [token]);
  if (tokenInDatabase.rowCount) throw new Error('Engangstokenet blev gemt i databasen uden hash.');
  const confirmed = await request('/me/guest-type/email-verification/confirm', { method: 'POST', body: { token } });
  if (confirmed.response.status !== 200 || confirmed.payload.confirmedGuestType !== 'internal') throw new Error('Lejermailen blev ikke bekræftet.');
  const currentUser = await request('/me', { authenticated: true });
  if (currentUser.payload.verificationStatus !== 'confirmed_internal') throw new Error('Profilstatus blev ikke opdateret efter verificering.');
  const newMenu = await request(`/lunch/menu?outletId=${outlets.payload[0].id}`, { authenticated: true });
  if (newMenu.payload.items[0]?.amountOre !== 3095) throw new Error('Intern pris blev ikke anvendt ved nyt menuopslag efter verificering.');
  const reusedToken = await request('/me/guest-type/email-verification/confirm', { method: 'POST', body: { token } });
  if (reusedToken.response.status !== 410) throw new Error('Verificeringstokenet kunne genbruges.');
  const expiredEmail = `employee-expired-${randomUUID()}@madkastellet-demo.dk`;
  await pool.query("UPDATE email_verifications SET created_at=now()-interval '61 seconds' WHERE user_id=$1", [userId]);
  const expiredRequest = await request('/me/guest-type/email-verification', { method:'POST', authenticated:true, body:{email:expiredEmail} });
  if (expiredRequest.response.status !== 202) throw new Error('Kunne ikke oprette udløbstest for engangstoken.');
  const expiredToken = await mailTokenFor(expiredEmail);
  if (!expiredToken) throw new Error('Mailpit modtog ikke udløbstest-linket.');
  await pool.query('UPDATE email_verifications SET expires_at=now()-interval \'1 second\' WHERE token_hash=$1', [createHash('sha256').update(expiredToken).digest('hex')]);
  const expiredConfirm = await request('/me/guest-type/email-verification/confirm', { method:'POST', body:{token:expiredToken} });
  if (expiredConfirm.response.status !== 410) throw new Error('Et udløbet verificeringstoken blev accepteret.');
  const logout = await request('/auth/logout', { method: 'POST', authenticated: true });
  if (logout.response.status !== 204) throw new Error('Logout/revokering fejlede.');
  sessionCookie = undefined; csrfToken = undefined;
  const adminLogin = await request('/auth/login', { method: 'POST', body: { email: 'admin@demo.local', password: process.env.DEMO_PASSWORD ?? 'lokal-demo-skift-mig-2026', platform: 'web' } });
  if (adminLogin.response.status !== 200) throw new Error('Demoadministratoren kunne ikke logge ind.');
  sessionCookie = adminLogin.response.headers.get('set-cookie')?.split(';')[0]; csrfToken = adminLogin.payload.csrfToken;
  for (const path of ['/admin/hubs','/admin/products','/admin/users','/admin/lessees']) {
    const result = await request(path, { authenticated:true });
    if (result.response.status !== 200 || !Array.isArray(result.payload)) throw new Error(`Admin-API ${path} fejlede.`);
  }
  const adminLogout = await request('/auth/logout', { method:'POST', authenticated:true });
  if (adminLogout.response.status !== 204) throw new Error('Admin-sessionen kunne ikke lukkes.');
  sessionCookie = undefined; csrfToken = undefined;
  const internalEmail = `worker-${randomUUID()}@nordic.example`;
  const internalLogin = await request('/auth/register', { method:'POST', body:{ email:internalEmail, password:`Internal-${randomUUID()}-only`, name:'Intern smoke test', defaultHubId:hubId, platform:'web' } });
  if (internalLogin.response.status !== 201 || internalLogin.payload.verificationEmailSent !== true) throw new Error(`Intern registrering fejlede (${internalLogin.response.status}).`);
  userId = internalLogin.payload.user.id; userIds.push(userId);
  sessionCookie = internalLogin.response.headers.get('set-cookie')?.split(';')[0]; csrfToken = internalLogin.payload.csrfToken;
  if (internalLogin.payload.user.verificationStatus !== 'pending') throw new Error('Ny intern profil fik ikke status afventer.');
  const beforeConfirmation = await request(`/lunch/menu?outletId=${outlets.payload[0].id}`, { authenticated:true });
  if (beforeConfirmation.payload.items[0]?.amountOre !== 6190) throw new Error('Ubekræftet intern gæst fik ikke ekstern pris.');
  const registeredToken = await mailTokenFor(internalEmail);
  if (!registeredToken) throw new Error('Intern registrering sendte ikke verificeringsmail til registreringsmailen.');
  const registrationConfirm = await request('/me/guest-type/email-verification/confirm', { method:'POST', body:{token:registeredToken} });
  if (registrationConfirm.response.status !== 200 || registrationConfirm.payload.verificationStatus !== 'confirmed_internal') throw new Error('Mail fra intern registrering kunne ikke bekræftes uden login.');
  await pool.query("UPDATE users SET confirmed_guest_type='external',declared_guest_type='internal' WHERE id=$1", [userId]);
  const manualAdmin = await request('/auth/login', { method:'POST', body:{email:'admin@demo.local',password:process.env.DEMO_PASSWORD??'lokal-demo-skift-mig-2026',platform:'web'} });
  if (manualAdmin.response.status !== 200) throw new Error('Admin kunne ikke logge ind til manuel gæstetypegodkendelse.');
  sessionCookie = manualAdmin.response.headers.get('set-cookie')?.split(';')[0]; csrfToken = manualAdmin.payload.csrfToken;
  const manuallyApproved = await request(`/admin/users/${userId}/guest-type`, { method:'POST', authenticated:true, body:{confirmedGuestType:'internal'} });
  if (manuallyApproved.response.status !== 200 || manuallyApproved.payload.confirmedGuestType !== 'internal') throw new Error('Admin kunne ikke manuelt bekræfte en intern gæst.');
  const invalidRegistration = await request('/auth/register', { method:'POST', body:{ email:`worker-${randomUUID()}@example.test`, password:`Internal-${randomUUID()}-only`, name:'Invalid domain smoke test', defaultHubId:hubId, declaredGuestType:'internal', platform:'web' } });
  if (invalidRegistration.response.status !== 400) throw new Error('Registrering accepterede klientens gæstetype.');
  process.stdout.write('PASS: ekstern/intern registrering, Mailpit, cross-browser engangstoken, throttle, udløb/genbrug, status og prisændring, manipulation af gæstetype/pris, Fake betaling og admin-API.\n');
} catch (error) {
  process.stderr.write(`${error.message} [sidste API-kald: ${lastRequest}]\n`);
  process.exitCode = 1;
} finally {
  if (purchaseId) await pool.query('DELETE FROM lunch_purchases WHERE id=$1', [purchaseId]);
  if (paymentId) await pool.query('DELETE FROM payments WHERE id=$1', [paymentId]);
  for (const id of userIds) await pool.query('DELETE FROM auth_sessions WHERE user_id=$1', [id]);
  for (const id of userIds) await pool.query('DELETE FROM users WHERE id=$1', [id]);
  await pool.end();
}
