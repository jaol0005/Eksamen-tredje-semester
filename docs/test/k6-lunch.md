# Belastningstest: frokostkøb (k6)

Kørt: 2026-12-08T09:35:37.797Z (UTC) med k6 i Docker Compose mod `http://api:3000/api` (PAYMENT_GATEWAY=fake).

Scenarie: 30 køb pr. minut i 20s (constant-arrival-rate) fordelt på 20 testgæster. Hvert køb: menu → start betaling → godkend på testgatewayen → verify → statusopslag → betalingsskærm.

## Tærskler

| Metrik | Tærskel | Resultat |
|---|---|---|
| `http_req_duration{name:start}` | `p(95)<2000` | Bestået |
| `http_req_duration{name:status}` | `p(95)<2000` | Bestået |
| `http_req_duration{name:verify}` | `p(95)<2000` | Bestået |
| `checks` | `rate>0.99` | Bestået |
| `http_req_failed` | `rate<0.01` | Bestået |

## Svartider pr. kald

| Kald | Antal | Median | p95 | Max |
|---|---|---|---|---|
| {expected_response:true} | – | 5 ms | 41 ms | 45 ms |
| {name:start} | – | 8 ms | 10 ms | 12 ms |
| {name:status} | – | 2 ms | 2 ms | 2 ms |
| {name:verify} | – | 5 ms | 6 ms | 7 ms |

## Samlet

- Iterationer: 11
- HTTP-kald: 87
- Fejlede kald: 0.00 %
- Checks bestået: 100.00 %
- Svartid alle kald: median 5 ms, p95 41 ms
