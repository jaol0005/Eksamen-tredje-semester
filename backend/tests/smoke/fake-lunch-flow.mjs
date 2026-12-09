import { randomUUID } from 'node:crypto';

const baseUrl = process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3000/api';
const origin = process.env.WEB_ORIGIN ?? 'http://localhost:8080';
const email = `smoke-${randomUUID()}@example.test`;
const password = `Smoke-${randomUUID()}-only`;
let userId;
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
  const hubsResult = await request('/hubs');
  if (!hubsResult.response.ok || !hubsResult.payload[0]) throw new Error('GET /hubs fejlede.');
  const hubId = hubsResult.payload[0].id;
  const register = await request('/auth/register', { method: 'POST', body: { email, password, name: 'Fase 1 smoke test', defaultHubId: hubId, platform: 'web' } });
  if (register.response.status !== 201) throw new Error(`POST /auth/register svarede ${register.response.status}: ${register.payload?.message}`);
  userId = register.payload.user.id;
  csrfToken = register.payload.csrfToken;
  sessionCookie = register.response.headers.get('set-cookie')?.split(';')[0];
  if (!sessionCookie || !csrfToken) throw new Error('Websession eller CSRF-token mangler.');

  const outlets = await request(`/outlets?hubId=${hubId}`, { authenticated: true });
  if (!outlets.response.ok || !outlets.payload[0]) throw new Error('GET /outlets fejlede.');
  const menu = await request(`/lunch/menu?outletId=${outlets.payload[0].id}`, { authenticated: true });
  if (!menu.response.ok || !menu.payload.items[0]) throw new Error('GET /lunch/menu fejlede.');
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
  const receipt = await request(`/lunch/purchases/${purchaseId}/receipt`, { authenticated: true });
  if (receipt.response.status !== 200 || receipt.payload.label !== 'Simuleret testbetaling' || !Array.isArray(receipt.payload.theme?.colors)) throw new Error(`Receipt blev ikke kun vist efter verificering (${receipt.response.status}); purchase=${JSON.stringify(purchase.payload)} receipt=${JSON.stringify(receipt.payload)}`);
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
  const workEmail = `employee-${randomUUID()}@madkastellet-demo.dk`;
  const requested = await request('/me/guest-type/email-verification', { method: 'POST', authenticated: true, body: { email: workEmail } });
  if (requested.response.status !== 202) throw new Error(`Mailbekræftelse svarede ${requested.response.status}: ${requested.payload?.message}`);
  let token;
  for (let attempt = 0; attempt < 30 && !token; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const inbox = await fetch('http://mail:8025/api/v1/messages?limit=20').then((r) => r.json());
    const message = (inbox.messages ?? []).find((item) => (item.To ?? []).some((recipient) => recipient.Address === workEmail));
    if (!message) continue;
    const details = await fetch(`http://mail:8025/api/v1/message/${encodeURIComponent(message.ID)}`).then((r) => r.json());
    const body = `${details.Text ?? ''}\n${details.HTML ?? ''}`;
    token = body.match(/[?&]token=([A-Za-z0-9_-]+)/)?.[1];
  }
  if (!token) throw new Error('Mailpit modtog ikke et verificeringslink med engangstoken.');
  const confirmed = await request('/me/guest-type/email-verification/confirm', { method: 'POST', authenticated: true, body: { token } });
  if (confirmed.response.status !== 200 || confirmed.payload.confirmedGuestType !== 'internal') throw new Error('Lejermailen blev ikke bekræftet.');
  const reusedToken = await request('/me/guest-type/email-verification/confirm', { method: 'POST', authenticated: true, body: { token } });
  if (reusedToken.response.status !== 410) throw new Error('Verificeringstokenet kunne genbruges.');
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
  process.stdout.write('PASS: websession/CSRF → HUB/salgssted → dubletkøb → Fake charge/receipt/theme → Tableau view → 403 rollecheck → engangsmailbekræftelse → admin-API → logout.\n');
} catch (error) {
  process.stderr.write(`${error.message} [sidste API-kald: ${lastRequest}]\n`);
  process.exitCode = 1;
} finally {
  if (purchaseId) await pool.query('DELETE FROM lunch_purchases WHERE id=$1', [purchaseId]);
  if (paymentId) await pool.query('DELETE FROM payments WHERE id=$1', [paymentId]);
  if (userId) await pool.query('DELETE FROM auth_sessions WHERE user_id=$1', [userId]);
  if (userId) await pool.query('DELETE FROM users WHERE id=$1', [userId]);
  await pool.end();
}
