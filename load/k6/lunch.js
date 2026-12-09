import http from 'k6/http';
import { check } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const failures = new Rate('lunch_flow_failures');
const statusLookup = new Trend('lunch_status_lookup_ms', true);
const baseUrl = (__ENV.BASE_URL ?? 'http://web:8080/api').replace(/\/$/, '');

export const options = {
  scenarios: { lunch: { executor: 'constant-arrival-rate', rate: 30, timeUnit: '1m', duration: '5m', preAllocatedVUs: 5, maxVUs: 30 } },
  thresholds: { lunch_status_lookup_ms: ['p(95)<2000'], lunch_flow_failures: ['rate<0.01'] },
};

export function setup() {
  if (!__ENV.DEMO_PASSWORD) throw new Error('DEMO_PASSWORD skal angives til den lokale k6-demobruger.');
  const config = http.get(`${baseUrl}/payment-config`);
  if (!check(config, { 'FakePaymentGateway er aktiv': (r) => r.status === 200 && r.json('gateway') === 'fake' })) {
    throw new Error('k6-frokostforløbet kører kun med FakePaymentGateway.');
  }
  const hubs = http.get(`${baseUrl}/hubs`);
  const hubId = hubs.json('0.id');
  if (!check(hubs, { 'HUB findes': (r) => r.status === 200 && Boolean(hubId) })) throw new Error('k6 kunne ikke hente HUB-data.');
  const email = `load-${Date.now()}-${Math.floor(Math.random()*100000)}@example.test`;
  const register = http.post(`${baseUrl}/auth/register`, JSON.stringify({ email, password: __ENV.DEMO_PASSWORD, name: 'Fase 1 k6-test', defaultHubId: hubId, platform: 'native' }), { headers: { 'Content-Type': 'application/json' } });
  if (!check(register, { 'k6-testbruger kan oprettes': (r) => r.status === 201 && Boolean(r.json('accessToken')) })) throw new Error('k6-testbrugeren kunne ikke oprettes.');
  const token = register.json('accessToken');
  const outlets = http.get(`${baseUrl}/outlets?hubId=${hubId}`, { headers: { Authorization: `Bearer ${token}` } });
  const outletId = outlets.json('0.id');
  const menu = http.get(`${baseUrl}/lunch/menu?outletId=${outletId}`, { headers: { Authorization: `Bearer ${token}` } });
  const productId = menu.json('items.0.id');
  if (!check(menu, { 'frokostmenu er tilgængelig': (r) => r.status === 200 && Boolean(productId) })) throw new Error('k6 kunne ikke hente frokostmenuen.');
  return { token, outletId, productId, email };
}

export function teardown(data) {
  http.post(`${baseUrl}/auth/logout`, null, { headers: { Authorization: `Bearer ${data.token}` } });
  console.log(`K6_TEST_USER=${data.email}`);
}

export default function (data) {
  const headers = { Authorization: `Bearer ${data.token}`, 'Content-Type': 'application/json' };
  const started = http.post(`${baseUrl}/lunch/purchases`, JSON.stringify({ outletId: data.outletId, productId: data.productId, method: 'card' }), { headers });
  const purchaseId = started.json('purchaseId');
  const startedOk = check(started, { 'frokostbetaling startes': (r) => [200,201].includes(r.status) && Boolean(purchaseId) });
  failures.add(!startedOk);
  if (!startedOk) return;
  const verified = http.post(`${baseUrl}/lunch/purchases/${purchaseId}/verify`, null, { headers });
  failures.add(!check(verified, { 'backend verificerer Fake-betalingen': (r) => r.status === 200 && ['confirmed','pending','failed'].includes(r.json('status')) }));
  const before = Date.now();
  const status = http.get(`${baseUrl}/lunch/purchases/${purchaseId}`, { headers });
  statusLookup.add(Date.now() - before);
  failures.add(!check(status, { 'statusopslag svarer': (r) => r.status === 200 && Boolean(r.json('status')) }));
}
