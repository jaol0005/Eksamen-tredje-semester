# Quickstart: Validér fase 2 – Takeaway

**Plan**: [plan2.md](./memory/plan2.md) | **Kontrakt**: [contracts/openapi-takeaway.yaml](./memory/contracts/openapi-takeaway.yaml)

Denne guide viser, at takeaway virker fra ende til anden. Den beskriver ikke koden.

## Forudsætninger

- Docker og Docker Compose.
- `.env` oprettet ud fra `.env.example` med Nets' test-nøgler (`NETS_SECRET_KEY`,
  `NETS_CHECKOUT_KEY`), `NETS_WEBHOOK_AUTH` og `PAYMENT_GATEWAY=nets` (eller `fake` uden
  internet).
- En adresse, som både iPhone og Nets kan nå, hvis webhooks skal testes mod Nets (ellers bruges
  `/verify` ved tilbagevenden, som også er nok til C2).

## 1. Start løsningen

```bash
docker compose up --build
```

Forventet: `web`, `api` og `db` er healthy; Swagger UI på `http://localhost:3000/api/docs`
viser takeaway-endpoints; seed har indlæst takeaway-retterne, afhentningsopsætning for HUB1–3,
testgæster (intern og ekstern), en personalekonto pr. HUB og en admin.

## 2. Automatiske tests

```bash
docker compose run --rm api npm test
```

Forventet: alle tests består, herunder `tests/integration/takeaway-*.test.js` (betaling,
idempotens, pris, roller, status, import).

## 3. Demoforløb (SC-001, SC-002, US1–US3)

| # | Handling | Forventet |
|---|---|---|
| 1 | Log ind som testgæst på iPhone, vælg Takeaway, læg 2 × *Dagens varme ret* i kurven | Pris pr. ret efter gæstetype |
| 2 | Behold det forvalgte tidspunkt, vælg Kort, tryk "Betal" | Nets' testbetalingsside åbner |
| 3 | Betal med Nets' testkort | Ordrebekræftelse med "Testbetaling", T-nummer, retter, beløb, sted og tid. Højst 4 trin talt |
| 4 | Log ind som personale for samme HUB på en tablet | Bestillingen ses inden for 30 s; produktionslisten viser 2 × *Dagens varme ret* |
| 5 | Gentag 1–3 og annullér på Nets' side | Ingen bekræftelse; intet nyt i køkkenet |
| 6 | Tryk "Klar" og derefter "Udleveret" på den første bestilling | Status skifter hos personale og gæst; et nyt tryk på "Udleveret" giver "Allerede udleveret" |
| 7 | Prøv at vælge et tidspunkt efter fristen | Tidspunktet kan ikke vælges |

**Trintælling (SC-001)**, talt 8/12 i webappen med testgatewayen: 3 trin, når den forvalgte tid
passer – (1) retter i kurven; menusiden viser det første ledige afhentningstidspunkt, tryk "Videre
til betaling"; (2) Kort er forvalgt, tryk "Betal"; (3) betal på betalingssiden. Bekræftelsen åbner
automatisk. Vil gæsten have en anden tid, trykker gæsten "Vælg en anden tid", og det giver 4 trin
(T073).

## 4. Kontraktfejl i Swagger UI eller Insomnia

- `POST /api/takeaway/orders` uden token → 401; med personaletoken → 403.
- Samme request med `"price": 1` eller `"guestType": "internal"` → 400.
- `GET /api/staff/takeaway/orders` med gæstetoken → 403.

## 5. Belastningstest (SC-005)

```bash
docker compose --profile load run --rm k6 run /scripts/takeaway.js
```

Forventet: tærsklen `p(95)<2000` er opfyldt ved 30 iterationer/min (mod `FakePaymentGateway`).

## 6. Data til Tableau (SC-006, SC-007)

- Kør importen af kassedata for september 2026 (se README).
- Som `tableau_reader`: `SELECT sum(quantity), sum(amount_ore) FROM reporting.v_sales WHERE
  source='Historisk import' AND sales_type='takeaway' AND ordered_at_local >= '2026-09-01' AND
  ordered_at_local < '2026-10-01'` → 1128 og 4510000.
- Testbestillingerne fra trin 3 står med `source='App'`, `is_test=true`, HUB og gæstetype.
- `INSERT` som `tableau_reader` → permission denied.
