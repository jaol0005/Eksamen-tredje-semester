// Belastningstest af frokostkøb (fase 1 T061; FR-020, SC-002, research-fase1.md R7):
// 30 køb pr. minut i 5 minutter. Hvert køb: start betaling → betal (testgateway) → verify →
// statusopslag. Krav: p95 < 2000 ms for statusopslag (verify og GET), og ingen fejl.
// Kør: docker compose --profile load run --rm k6 run /scripts/lunch.js
import http from 'k6/http';
import { check } from 'k6';
import { API, auth, approveFakePayment, markdownReport, registerGuests } from './common.js';

const DURATION = __ENV.DURATION || '5m';

export const options = {
  scenarios: {
    lunch: { executor: 'constant-arrival-rate', rate: 30, timeUnit: '1m', duration: DURATION, preAllocatedVUs: 10, maxVUs: 30 },
  },
  thresholds: {
    'http_req_duration{name:verify}': ['p(95)<2000'],
    'http_req_duration{name:status}': ['p(95)<2000'],
    'http_req_duration{name:start}': ['p(95)<2000'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

export function setup() {
  const { tokens, hub } = registerGuests(20, 'HUB1');
  return { tokens, outletId: hub.outlets.find((o) => o.active).id };
}

export default function (data) {
  const token = data.tokens[(__VU + __ITER) % data.tokens.length];
  const opts = auth(token);

  const menu = http.get(`${API}/lunch/menu?outletId=${data.outletId}`, { ...opts, tags: { name: 'menu' } });
  check(menu, { 'menu 200': (r) => r.status === 200 });
  const productId = menu.json('items.0.id');

  const start = http.post(`${API}/lunch/purchases`, JSON.stringify({ outletId: data.outletId, productId, method: 'card' }), {
    ...opts,
    tags: { name: 'start' },
  });
  check(start, { 'køb startet (201/200)': (r) => r.status === 201 || r.status === 200 });
  const { purchaseId, checkoutUrl } = start.json();

  approveFakePayment(checkoutUrl);

  const verify = http.post(`${API}/lunch/purchases/${purchaseId}/verify`, null, { ...opts, tags: { name: 'verify' } });
  check(verify, { 'betaling bekræftet': (r) => r.status === 200 && r.json('status') === 'confirmed' });

  const status = http.get(`${API}/lunch/purchases/${purchaseId}`, { ...opts, tags: { name: 'status' } });
  check(status, { 'status kan vise betalingsskærm': (r) => r.status === 200 && r.json('canShowReceipt') === true });

  const receipt = http.get(`${API}/lunch/purchases/${purchaseId}/receipt`, { ...opts, tags: { name: 'receipt' } });
  check(receipt, { 'betalingsskærm 200': (r) => r.status === 200 });
}

export function handleSummary(data) {
  const report = markdownReport(
    'Belastningstest: frokostkøb (k6)',
    data,
    `Scenarie: 30 køb pr. minut i ${DURATION} (constant-arrival-rate) fordelt på 20 testgæster. Hvert køb: menu → start betaling → godkend på testgatewayen → verify → statusopslag → betalingsskærm.`,
  );
  return { '/reports/k6-lunch.md': report, stdout: report };
}
