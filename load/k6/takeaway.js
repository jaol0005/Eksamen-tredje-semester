// Belastningstest af takeaway (fase 2 T064; SC-005, C4): 30 bestillinger pr. minut i 5 minutter,
// mens køkkenet poller oversigten hvert 10. sekund. Krav: p95 < 2000 ms og ingen fejl.
// Kør: docker compose --profile load run --rm k6 run /scripts/takeaway.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { API, auth, approveFakePayment, login, markdownReport, registerGuests } from './common.js';

const DURATION = __ENV.DURATION || '5m';

export const options = {
  scenarios: {
    orders: { executor: 'constant-arrival-rate', rate: 30, timeUnit: '1m', duration: DURATION, preAllocatedVUs: 10, maxVUs: 30, exec: 'order' },
    kitchen: { executor: 'constant-vus', vus: 3, duration: DURATION, exec: 'kitchen' },
  },
  thresholds: {
    'http_req_duration{name:create}': ['p(95)<2000'],
    'http_req_duration{name:verify}': ['p(95)<2000'],
    'http_req_duration{name:staff-orders}': ['p(95)<2000'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

function addDays(date, n) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function setup() {
  const { tokens } = registerGuests(20, 'HUB2');
  const guest = auth(tokens[0]);
  const outlet = http.get(`${API}/takeaway/outlets`, guest).json().find((o) => o.hubCode === 'HUB2');
  const menu = http.get(`${API}/takeaway/menu?outletId=${outlet.outletId}`, guest).json();
  // Første dag med ledige tider (i dag, hvis fristen ikke er passeret).
  // k6 har ikke tidszonedata; dansk dato tilnærmes med UTC+1 (løkken finder alligevel første dag med tider).
  const today = new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10);
  let date;
  let slots = [];
  for (let i = 0; i < 10 && slots.length === 0; i += 1) {
    date = addDays(today, i);
    slots = http.get(`${API}/takeaway/slots?outletId=${outlet.outletId}&date=${date}`, guest).json('slots');
  }
  const staffToken = login('personale.hub2@madkastellet.test', __ENV.STAFF_PASSWORD || 'Madkastellet2026!');
  return { tokens, outletId: outlet.outletId, productIds: menu.map((m) => m.productId), slots, date, staffToken };
}

export function order(data) {
  const opts = auth(data.tokens[(__VU + __ITER) % data.tokens.length]);
  const lines = [
    { productId: data.productIds[__ITER % data.productIds.length], quantity: 1 + (__ITER % 2) },
    { productId: data.productIds[(__ITER + 1) % data.productIds.length], quantity: 1 },
  ];
  const pickupAt = data.slots[__ITER % data.slots.length];
  const create = http.post(`${API}/takeaway/orders`, JSON.stringify({ outletId: data.outletId, pickupAt, paymentMethod: 'card', lines }), {
    ...opts,
    tags: { name: 'create' },
  });
  check(create, { 'bestilling oprettet 201': (r) => r.status === 201 });
  if (create.status !== 201) return;
  const { order: created, checkoutUrl } = create.json();

  approveFakePayment(checkoutUrl);

  const verify = http.post(`${API}/takeaway/orders/${created.id}/verify`, null, { ...opts, tags: { name: 'verify' } });
  check(verify, { 'bestilling betalt': (r) => r.status === 200 && r.json('status') === 'paid' });
}

export function kitchen(data) {
  const opts = auth(data.staffToken);
  let etag;
  for (;;) {
    const res = http.get(`${API}/staff/takeaway/orders?outletId=${data.outletId}&date=${data.date}`, {
      headers: { ...opts.headers, ...(etag ? { 'If-None-Match': etag } : {}) },
      tags: { name: 'staff-orders' },
      responseCallback: http.expectedStatuses(200, 304),
    });
    check(res, { 'køkkenoversigt 200/304': (r) => r.status === 200 || r.status === 304 });
    etag = res.headers.Etag || res.headers.ETag || etag;
    sleep(10);
  }
}

export function handleSummary(data) {
  const report = markdownReport(
    'Belastningstest: takeaway (k6)',
    data,
    `Scenarie: 30 bestillinger pr. minut i ${DURATION} (constant-arrival-rate) fra 20 testgæster på HUB2 Kantinen, mens 3 køkkenskærme poller oversigten hvert 10. sekund med ETag.`,
  );
  return { '/reports/k6-takeaway.md': report, stdout: report };
}
