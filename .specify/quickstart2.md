# Quickstart: Validér fase 2 – Takeaway

**Date**: 2026-12-09 | **Plan**: [plan2.md](./memory/plan2.md) |
**Kontrakt**: [openapi-takeaway.yaml](./memory/contracts/openapi-takeaway.yaml) |
**Datamodel**: [data-model.md](./data-model.md)

Guiden viser, at takeaway virker fra ende til anden. Den beskriver ikke koden. Opstart, Nets'
testnøgler, iPhone-demo og import står i fase 1's [quickstart.md](./quickstart.md) og gentages
ikke her.

## Forudsætninger

- Fase 1 kører efter [quickstart.md](./quickstart.md) afsnit 1, inkl. `.env` med Nets' testnøgler.
- Fase 1 er bygget med de tre kerne-rettelser K1–K3 (plan2.md, "Afhængigheder af fase 1").
- Migrationerne `006_takeaway` og `007_takeaway_reporting` er kørt. Det sker selv ved opstart.
- Testbrugere fra seed: en ekstern gæst, en intern gæst (bekræftet via arbejdsmail), personale og
  admin. Adgangskoden står i `SEED_USER_PASSWORD`.

## 1. Start og tjek seed

```bash
docker compose up --build
```

Forventet:

- `db`, `api`, `web` og `mail` er healthy.
- Swagger UI på `/api/docs` viser grupperne `takeaway`, `takeaway-staff` og `takeaway-admin`.
- `GET /api/takeaway/pickup-options` som gæst viser HUB1, HUB2 og HUB3, hver med sin kantine,
  tidspunkterne 15.00–16.45 i skridt på 15 minutter og højst 5 dage. Kayīs og Madboderne er ikke
  med.
- `GET /api/takeaway/menu` viser 6 retter pr. kantine til 40,00 kr. (4.000 øre) for både den
  interne og den eksterne gæst.

## 2. Automatiske tests (C11)

```bash
docker compose run --rm api npm test
```

Forventet: Alle tests består, også `tests/integration/takeaway-*.test.js` og
`tests/contract/takeaway.contract.test.js`. Rækkerne i plan2.md, "Teststrategi (princip 11)",
skal stå som bestået i testrapporten.

## 3. Demoforløb på iPhone og tablet (SC-001–SC-004, US1–US3)

Brug den eksterne testgæst på iPhone og personalekontoen på en tablet eller computer. Bestil
før kl. 14.00 dansk tid, eller vælg en senere dag.

| # | Handling | Forventet | Krav |
|---|---|---|---|
| 1 | Åbn appen, tryk "Takeaway" på forsiden | Menuen for HUB1 Kantinen med den forvalgte afhentning øverst | FR-003, FR-008 |
| 2 | Læg 2 × *Dagens varme ret HUB1* og 1 × *Sprout* i kurven, behold afhentningen, tryk "Videre" | Skærmen "Betal" viser 120,00 kr., afhentning og metoder | FR-004, FR-009 |
| 3 | Vælg Kort, tryk "Betal", udfyld med det godkendte testkort fra panelet | Ordrebekræftelse med "Testbetaling", T-nummer, retter, 120,00 kr., sted og tid i dansk tid | FR-011, FR-016 |
| 4 | Tæl skærmene fra forsiden til betalingen | Højst 4 (forsiden, menu, betal, betaling). Notér i `docs/test/trintaelling.md` | SC-001 |
| 5 | Log ind som personale, vælg HUB1 og i dag | Bestillingen vises inden for 30 s under sit tidspunkt med navn og retter. Produktionslisten viser 2 × *Dagens varme ret HUB1* og 1 × *Sprout* | FR-019–FR-021, SC-003, SC-004 |
| 6 | Bestil igen og betal med det afviste testkort | "Ikke gennemført" med næste skridt hos gæsten. Intet nyt i køkkenet | FR-012, SC-002 |
| 7 | Bestil igen med MobilePay (simuleret) og derefter Apple Pay (simuleret) | Bekræftelsen står som "Simuleret" og "Testbetaling" | US1 scenarie 7 |
| 8 | Tryk "Klar" og derefter "Udleveret" på den første bestilling | Status skifter i oversigten og hos gæsten. Et nyt tryk på "Udleveret" giver "Allerede udleveret" | FR-022 |
| 9 | Tryk "Fortryd" | Bestillingen er "Klar til afhentning" igen uden udleveringstidspunkt | FR-022 |
| 10 | Markér *Globetrotter* som udsolgt i HUB1 i dag | Gæstens menu viser retten som udsolgt, og en bestilling med den giver en dansk fejl | FR-007, FR-024 |
| 11 | Prøv at vælge et tidspunkt efter fristen (efter kl. 14.00 for i dag) | Dagen eller tidspunktet kan ikke vælges | FR-006 |
| 12 | Log ind som admin, slå takeaway fra for HUB3's kantine | HUB3 forsvinder fra gæstens afhentningsvalg. Betalte bestillinger til HUB3 står stadig i køkkenet | FR-025 |

## 4. Fejlkoder i Swagger UI eller Insomnia

| Kald | Forventet |
|---|---|
| `POST /api/takeaway/orders` uden token | 401 `UNAUTHENTICATED` |
| Samme med personale- eller admintoken | 403 `FORBIDDEN` |
| Body med `"price": 1`, `"amountOre": 1` eller `"guestType": "internal"` | 400 `VALIDATION_ERROR`, ingen betaling |
| `pickupAt` uden for listen, efter fristen eller i fortiden | 422 `SLOT_UNAVAILABLE`, ingen betaling |
| En udsolgt eller deaktiveret ret, eller en ret, salgsstedet ikke udleverer | 422 `ITEM_UNAVAILABLE`, ingen betaling |
| Samme `Idempotency-Key` to gange | 201 og derefter 200 med samme `orderId` |
| Ny nøgle, mens en takeaway-betaling afventer | 409 `PAYMENT_PENDING` med `pendingOrderId` |
| `GET /api/staff/takeaway/overview` med gæste- eller admintoken | 403 `FORBIDDEN` |
| `PUT /api/admin/takeaway/sales-points/{id}/settings` med personaletoken | 403 `FORBIDDEN` |
| `POST …/collect` på en bestilling fra i går | 409 `PICKUP_DAY_OVER` |

## 5. Tid og vintertid (SC-009)

Enhedstesten i `tests/unit/takeaway-slots.test.js` viser, at kl. 16.00 dansk tid er
`2026-10-23T14:00:00Z` og `2026-10-26T15:00:00Z`, og at begge vises som 16.00. Integrationstesten
`tests/integration/takeaway-pickup.test.js` gør det samme gennem `GET /api/takeaway/pickup-options`
med fase 1's styrbare ur (`lib/clock.js`).

## 6. "Ikke afhentet" (FR-023)

Integrationstesten `tests/integration/takeaway-not-collected.test.js` flytter det falske ur fra
23.59.59 til 00.00.00 dansk tid og viser, at en betalt bestilling kan udleveres før midnat og
bliver "Ikke afhentet" bagefter. I demoen kan det ses dagen efter i gæstens "Mine bestillinger" og
i `reporting.v_takeaway_orders`.

## 7. Belastningstest (SC-005)

```bash
docker compose --profile load run --rm k6 run /scripts/takeaway.js
```

Forventet: Tærsklerne `http_req_duration{name:takeaway_status}: p(95)<2000`,
`http_req_duration{name:staff_overview}: p(95)<2000` og `http_req_failed: rate<0.01` er opfyldt
ved 30 bestillinger pr. minut med `CARD_GATEWAY=fake`. Resultatet står i
`load/results/takeaway-summary.json`.

## 8. Import og Tableau (SC-006, SC-007)

1. Importér kassedataene som i fase 1 (`docker compose exec api npm run import --
   /data/kassedata`).
2. Som `tableau_reader`:
   - Historisk takeaway i september: `SELECT sum(quantity), sum(amount_ore) FROM reporting.v_sales
     WHERE source = 'Historisk import' AND sales_type = 'Takeaway' AND period_month =
     '2026-09-01'` → 1128 og 4510000.
   - Frokost i september er uændret: 25.458 frokoster og 81.367.550 øre (fase 1 SC-008).
   - Appens testbestillinger fra afsnit 3 står i `reporting.v_takeaway_orders` med `source = 'App'`,
     `is_test = 'Ja'`, HUB, salgssted, gæstetype, afhentningstidspunkt og status.
   - `INSERT INTO reporting.v_takeaway_orders …` giver "permission denied".
3. Notér afstemningen i `docs/test/import-afstemning.md`, og skriv, om takeaway stod i *PLU rapport
   Total* (research R9).
