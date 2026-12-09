# Belastningstest: frokostkøb (k6)

> **Historisk reference – gruppens tidligere implementering.** Tallene nedenfor er ikke
> belastningstestresultater for denne selvstændige version. Gentag testen, når fase 1 er bygget.

Kørt: 2026-12-08T09:46:23.384Z (UTC) med k6 i Docker Compose mod `http://api:3000/api` (PAYMENT_GATEWAY=fake).

Scenarie: 30 køb pr. minut i 5m (constant-arrival-rate) fordelt på 20 testgæster. Hvert køb: menu → start betaling → godkend på testgatewayen → verify → statusopslag → betalingsskærm.

## Tærskler

| Metrik | Tærskel | Resultat |
|---|---|---|
| `http_req_failed` | `rate<0.01` | Bestået |
| `checks` | `rate>0.99` | Bestået |
| `http_req_duration{name:status}` | `p(95)<2000` | Bestået |
| `http_req_duration{name:start}` | `p(95)<2000` | Bestået |
| `http_req_duration{name:verify}` | `p(95)<2000` | Bestået |

## Svartider pr. kald

| Kald | Median | p95 | Max |
|---|---|---|---|
| alle vellykkede kald | 3 ms | 8 ms | 48 ms |
| start | 7 ms | 9 ms | 17 ms |
| status | 2 ms | 2 ms | 6 ms |
| verify | 4 ms | 7 ms | 12 ms |

## Samlet

- Iterationer: 151
- HTTP-kald: 927
- Fejlede kald: 0.00 %
- Checks bestået: 100.00 %
- Svartid alle kald: median 3 ms, p95 8 ms
