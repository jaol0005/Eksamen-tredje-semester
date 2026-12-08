// Fælles hjælpefunktioner til k6-testene. Kører mod API'et i Docker Compose med PAYMENT_GATEWAY=fake,
// så belastningen rammer vores egen kode og database – ikke Nets' testmiljø.
import http from 'k6/http';
import { check } from 'k6';

export const API = __ENV.API_URL || 'http://localhost:3000/api';
export const JSON_HEADERS = { 'Content-Type': 'application/json' };

export function auth(token) {
  return { headers: { ...JSON_HEADERS, Authorization: `Bearer ${token}` } };
}

/** Opretter et antal testgæster (unikke mails pr. kørsel) og returnerer deres tokens. */
export function registerGuests(count, hubCode = 'HUB1') {
  const hubs = http.get(`${API}/hubs`).json();
  const hub = hubs.find((h) => h.code === hubCode);
  const run = Date.now();
  const tokens = [];
  for (let i = 0; i < count; i += 1) {
    const res = http.post(
      `${API}/auth/register`,
      JSON.stringify({ email: `k6-${run}-${i}@madkastellet.test`, password: 'Belastning2026!', name: `Belastning ${i}`, defaultHubId: hub.id }),
      { headers: JSON_HEADERS },
    );
    check(res, { 'registrering 201': (r) => r.status === 201 });
    tokens.push(res.json('token'));
  }
  return { tokens, hub };
}

export function login(email, password) {
  const res = http.post(`${API}/auth/login`, JSON.stringify({ email, password }), { headers: JSON_HEADERS });
  check(res, { 'login 200': (r) => r.status === 200 });
  return res.json('token');
}

/** Godkender betalingen på testgatewayens side (svarer til at gæsten betaler hos Nets). */
export function approveFakePayment(checkoutUrl) {
  const id = checkoutUrl.split('/').pop();
  const res = http.post(`${API}/fake-gateway/checkout/${id}/approve`, null, { redirects: 0, tags: { name: 'fake-approve' } });
  check(res, { 'testbetaling godkendt (303)': (r) => r.status === 303 });
}

/** Markdown-rapport til docs/test/. */
export function markdownReport(title, data, extra = '') {
  const m = data.metrics;
  const fmt = (v) => (v === undefined ? '–' : `${Math.round(v)} ms`);
  const rows = Object.keys(m)
    .filter((k) => k.startsWith('http_req_duration{'))
    .sort()
    .map((k) => {
      const label = k === 'http_req_duration{expected_response:true}' ? 'alle vellykkede kald' : k.replace(/^http_req_duration\{name:(.*)\}$/, '$1');
      return `| ${label} | ${fmt(m[k].values.med)} | ${fmt(m[k].values['p(95)'])} | ${fmt(m[k].values.max)} |`;
    });
  const thresholds = Object.entries(m)
    .filter(([, v]) => v.thresholds)
    .flatMap(([name, v]) => Object.entries(v.thresholds).map(([t, r]) => `| \`${name}\` | \`${t}\` | ${r.ok ? 'Bestået' : 'IKKE bestået'} |`));
  return `# ${title}

Kørt: ${new Date().toISOString()} (UTC) med k6 i Docker Compose mod \`${API}\` (PAYMENT_GATEWAY=fake).

${extra}

## Tærskler

| Metrik | Tærskel | Resultat |
|---|---|---|
${thresholds.join('\n')}

## Svartider pr. kald

| Kald | Median | p95 | Max |
|---|---|---|---|
${rows.join('\n')}

## Samlet

- Iterationer: ${m.iterations?.values.count ?? 0}
- HTTP-kald: ${m.http_reqs?.values.count ?? 0}
- Fejlede kald: ${((m.http_req_failed?.values.rate ?? 0) * 100).toFixed(2)} %
- Checks bestået: ${((m.checks?.values.rate ?? 0) * 100).toFixed(2)} %
- Svartid alle kald: median ${fmt(m.http_req_duration?.values.med)}, p95 ${fmt(m.http_req_duration?.values['p(95)'])}
`;
}
