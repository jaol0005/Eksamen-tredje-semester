# Belastningstest: takeaway (k6)

> **Historisk reference – gruppens tidligere implementering.** Tallene nedenfor er ikke
> belastningstestresultater for denne selvstændige version. Gentag testen, når fase 2 er bygget.

Kørt: 2026-12-08T09:51:54.762Z (UTC) med k6 i Docker Compose mod `http://api:3000/api` (PAYMENT_GATEWAY=fake).

Scenarie: 30 bestillinger pr. minut i 5m (constant-arrival-rate) fra 20 testgæster på HUB2 Kantinen, mens 3 køkkenskærme poller oversigten hvert 10. sekund med ETag.

## Tærskler

| Metrik | Tærskel | Resultat |
|---|---|---|
| `http_req_duration{name:staff-orders}` | `p(95)<2000` | Bestået |
| `checks` | `rate>0.99` | Bestået |
| `http_req_failed` | `rate<0.01` | Bestået |
| `http_req_duration{name:create}` | `p(95)<2000` | Bestået |
| `http_req_duration{name:verify}` | `p(95)<2000` | Bestået |

## Svartider pr. kald

| Kald | Median | p95 | Max |
|---|---|---|---|
| alle vellykkede kald | 5 ms | 23 ms | 44 ms |
| create | 11 ms | 15 ms | 34 ms |
| staff-orders | 9 ms | 24 ms | 28 ms |
| verify | 4 ms | 6 ms | 8 ms |

## Samlet

- Iterationer: 150
- HTTP-kald: 574
- Fejlede kald: 0.00 %
- Checks bestået: 100.00 %
- Svartid alle kald: median 5 ms, p95 23 ms
