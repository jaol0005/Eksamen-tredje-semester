# Implementation Plan: Fase 2 – Takeaway med forudbetaling og afhentningstidspunkt

**Branch**: `002-takeaway` | **Date**: 2026-12-07, opdateret 2026-12-11 | **Spec**: [spec2.md](./spec2.md)

> **Ændret 2026-12-11 (feedback fra Martine):** Gæstetypen er fjernet fra brugeren. Takeaway
> beregner altid prisen ud fra medarbejderprisen (`prices.guest_type = 'internal'`), og
> `takeaway_orders.guest_type` er derfor altid `internal`. Se [plan.md](./plan.md), afsnittet
> "Ændringer efter feedback fra Martine".

**Input**: Feature specification from `.specify/memory/spec2.md`

**Constitution**: versionsforslag 2.0.0 (`.specify/memory/constitution.md`, afventer gruppens
godkendelse)

## Summary

Gæsten bestiller en eller flere takeaway-retter til et afhentningstidspunkt og betaler med kort,
Apple Pay eller MobilePay gennem den samme Nets-betalingsadapter som frokost. Backenden opretter
bestillingen med en serverberegnet pris, starter betalingen hos Nets og markerer først
bestillingen som betalt, når den selv har hentet betalingens status hos Nets og fundet det
rigtige beløb. Betaling og bestilling opdateres i én databasetransaktion, og en unik
gateway-reference sikrer, at gentagne bekræftelser giver én betaling og én bestilling.
Køkkenet ser kun betalte bestillinger i en oversigt, der henter nye data hvert 10. sekund, og
får en produktionsliste med antal pr. ret. Personalet markerer bestillinger som klar og
udleveret; et baggrundsjob sætter ikke hentede bestillinger til "Ikke afhentet". Takeaway
indgår i det samme læsbare view til Tableau som frokost, og importen af kassedata markerer de
historiske takeaway-linjer.

**Forhold til fase 1:** Fase 1-spec'en (`.specify/memory/spec.md`) følger constitution 2.0.0:
gæsten betaler via Nets og viser en digital betalingsskærm ved buffeten. QR-scanning og
registrering af den faktiske udlevering er en mulig senere udvidelse, som beskrives i TO-BE,
og ligger uden for prototypen (constitution "Afgrænsning"). Hverken fase 1 eller fase 2 bygger
derfor QR-scanning. Takeaway genbruger fase 1's profil, stamdata, betalingsadapter
og dataimport. Fase 1 ejer den fælles kerne ([plan.md](./plan.md), afsnittet "Fælles kerne og
fase 2"), og den bygges kun dér. [tasks2.md](./tasks2.md) henviser til fase 1's [Kerne]-tasks i
stedet for at bygge dem igen, og takeaway-kontrakten udvider `openapi-core.yaml` uden at
definere dens paths igen. Fase 2's migrationer nummereres efter fase 1's (004 og 005).

## Technical Context

**Language/Version**: JavaScript (Node.js 22 LTS) i backenden; TypeScript i Expo-frontenden

**Primary Dependencies**: Express 5, `pg`, `node-pg-migrate`, `zod` (validering),
`swagger-ui-express` + `yaml` (OpenAPI), `jsonwebtoken` + `bcrypt` (login), `pino` (logning);
Expo SDK med Expo Router og React Native Web (PWA)

**Storage**: PostgreSQL 17

**Testing**: Vitest + Supertest mod en test-database i Docker; betalingsgatewayen erstattes af en
`FakePaymentGateway` (C8, C11); k6 til belastningstest; Insomnia og Swagger UI til manuel test

**Target Platform**: Docker Compose på Linux/macOS; PWA i browser på iPhone, tablet og computer

**Project Type**: Webapplikation (frontend + REST API + database)

**Performance Goals**: Opslag af bestillinger og betalingsstatus < 2 s (p95) ved mindst
22 transaktioner i minuttet (C4, SC-005); ny betalt bestilling synlig i køkkenet < 30 s (SC-003)

**Constraints**: Ingen kortdata på egen server; kun Nets testmiljø; beløb i øre; UTC i
databasen og dansk tid i brugerfladen; danske tekster og engelske navne i kode

**Scale/Scope**: Ca. 51 takeaway-stk. pr. dag fordelt på 3 HUB'er og ca. 23 bestillinger pr.
dag (KD-TA); 10 takeaway-varer; 3 roller

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Princip | Hvordan planen overholder det | Status |
|---|---|---|---|
| 1 | Sporbarhed | Hver task i `tasks2.md` henviser til et FR i spec, og hvert FR har en kilde. Ingen funktioner ud over spec (fx ingen kapacitetsstyring eller notifikationer). | ✅ |
| 2 | Betalingsstatus bekræftes af Nets | `PaymentService.verify()` henter betalingen hos Nets (`GET /v1/payments/{id}`) og sammenligner beløb og reference, før en bestilling bliver `paid`. Klientens "retur fra betaling" udløser kun en verificering. `UNIQUE(gateway_payment_id)` + rækkelås giver én bekræftelse og én bestilling. Afventende, afviste og annullerede betalinger vises ikke i køkkenet. | ✅ |
| 3 | Digital betalingsbekræftelse | Ordrebekræftelsen viser "Testbetaling", ordrenummer, dato og salgssted. Ingen scanning ved afhentning. Dagens visuelle udtryk fra fase 1 genbruges på ordrebekræftelsen. | ✅ |
| 4 | Hurtigt og enkelt | Højst 4 trin (FR-007); første ledige tidspunkt forvalgt. Danske fejlbeskeder med næste skridt. k6-scenarie med 22+ tx/min, p95 < 2 s, beskrevet i [research.md](../research.md#r7). | ✅ |
| 5 | Data og priser | Pris beregnes i `takeaway.service` ud fra medarbejderprisen (ændret 11/12); `price`/`guestType` i request afvises af zod-skemaet (`strict()`). `timestamptz` i UTC, visning med `Europe/Copenhagen`. Felterne `source` og `is_test` på hver bestilling. Read-only view til Tableau. | ✅ |
| 6 | Tableau og før/efter | Takeaway kommer med i `reporting.v_sales` med `sales_type = 'takeaway'`. Importen afstemmer takeaway i september: 1.128 stk., 45.100 kr. (SC-007). Dashboardets fire visninger ændres ikke. | ✅ |
| 7 | Sikkerhed og roller | Roller `guest`, `staff`, `admin`; 401/403 via fælles middleware; staff ser kun egne salgssteder (`staff_outlets`). Kun Nets' hostede betalingsside; ingen kortdata. Tabel over kort, Apple Pay og MobilePay i [research.md](../research.md#r2). | ✅ |
| 8 | Lagdelt arkitektur | Expo-PWA → Express REST API → PostgreSQL. Seks selvstændige moduler som princip 8 kræver: `users`, `locations` (HUB'er og salgssteder), `catalog` (produkter og priser), `payments`, `takeaway` og `import`. Modulet `takeaway` har egne routes/services og bruger `payments` gennem `PaymentService`; ingen egen betalingsløsning. Kontrakt i [contracts/openapi-takeaway.yaml](./contracts/openapi-takeaway.yaml), flettes ind i `backend/openapi.yaml`. Fase 3 kan tilføjes som nye moduler. | ✅ |
| 9 | Dataintegritet | 3NF-tabeller med PK/FK (se [data-model.md](../data-model.md)); beløb `integer` i øre; betaling + bestilling i én transaktion; versionerede migrationer. Eneste bevidste denormalisering: pris pr. linje og gæstetype kopieres til bestillingen, fordi en betalt bestilling ikke må ændres af senere prisændringer (FR-023). | ✅ |
| 10 | Drift med én kommando | Ingen nye services; takeaway kører i `api`. Seed udvides med takeaway-retter, afhentningsopsætning og en personalekonto pr. HUB. Timeout på 10 s mod Nets og `statement_timeout` på 5 s / forbindelsestimeout på 3 s mod databasen; manglende svar fra Nets eller databasen giver `pending_payment` og en rullet-tilbage transaktion, aldrig `paid`. Fejl i betaling og bestilling logges med tidspunkt, `paymentId` og `orderId`. k6 er et engangsjob i profilen `load` og ikke en driftsservice, så kravet om healthchecks gælder `web`, `api` og `db`. | ✅ |
| 11 | Test | Automatiske tests for verificering, afvist/annulleret/afventende, manglende svar fra Nets og fra databasen, sen bekræftelse af en udløbet bestilling, gentagne og samtidige bekræftelser (én bestilling), pris/gæstetype fra klient, 401/403 og takeaway i importen. | ✅ |
| 12 | AI og ejerskab | Promptlog i `docs/prompts/2026-12-07-plan-tasks-fase2.md`; spec, plan og tasks opdateres sammen. | ✅ |

**Re-check efter Phase 1 design**: Datamodellen og kontrakten ændrer ikke vurderingen. Ingen
overtrædelser; Complexity Tracking er tom.

**Re-check efter `/speckit-analyze` (2026-12-07)**: Modulerne er delt som princip 8 kræver
(`locations` og `catalog`), og timeouts og logning mod databasen er tilføjet (princip 10).

**Forbehold**: Constitution 2.0.0 er endnu ikke vedtaget af gruppen. Både fase 1 og fase 2 bygger
på 2.0.0, så planen skal tjekkes igen, hvis versionsforslaget ændres, før det vedtages.

## Project Structure

### Documentation (this feature)

```text
.specify/
├── research.md          # Phase 0
├── data-model.md        # Phase 1
├── quickstart2.md       # Phase 1
└── memory/
    ├── constitution.md
    ├── spec.md          # fase 1
    ├── spec2.md         # fase 2 (takeaway)
    ├── plan2.md         # denne fil
    ├── contracts/
    │   └── openapi-takeaway.yaml
    └── tasks2.md        # /speckit-tasks
```

### Source Code (repository root)

```text
docker-compose.yml               # web (PWA), api, db med healthchecks; k6 som engangsjob (profil "load")
.env.example

backend/
├── openapi.yaml                 # samlet kontrakt (takeaway-delen fra contracts/)
├── migrations/                  # node-pg-migrate, versioneret i git
├── seed/                        # testdata (C10)
├── src/
│   ├── app.js                   # Express, Swagger UI på /api/docs
│   ├── server.js
│   ├── config.js                # miljøvariabler pr. miljø
│   ├── db/                      # pool, withTransaction()
│   ├── middleware/              # auth (401/403), validate (zod), errors
│   ├── adapters/
│   │   ├── payment-gateway/     # PaymentGateway-interface, NetsGateway, FakePaymentGateway
│   │   └── pos/                 # PosImportAdapter (eksportfiler)
│   ├── modules/
│   │   ├── users/               # profil, login, lejere
│   │   ├── locations/           # hubs, outlets (HUB og salgssted er separate entiteter)
│   │   ├── catalog/             # products, prices
│   │   ├── payments/            # PaymentService, webhook
│   │   ├── takeaway/            # routes, service, slots, order-number, job for "Ikke afhentet"
│   │   └── import/              # historiske kassedata
│   └── lib/                     # time (UTC/dansk tid), money (øre)
└── tests/
    ├── unit/
    ├── integration/
    └── contract/

frontend/                        # Expo (React Native Web, PWA)
├── app/
│   ├── (guest)/takeaway/        # menu, kurv, tidspunkt, betaling, bekræftelse, mine bestillinger
│   ├── (staff)/takeaway/        # oversigt, produktionsliste
│   └── (admin)/                 # stamdata inkl. takeaway-retter og afhentningsopsætning
├── src/api/                     # klient genereret ud fra openapi.yaml
└── src/components/

load/
└── k6/takeaway.js
```

**Structure Decision**: Webapplikation med `backend/` og `frontend/` som constitution princip 8
og de teknologiske rammer beskriver. Takeaway er ét modul i `backend/src/modules/takeaway` og én
route-gruppe i frontenden, så fase 3 kan tilføjes som nye moduler ved siden af. Gæsten vælger
afhentningssted ud fra `GET /api/takeaway/outlets`, som kun viser salgssteder med
afhentningsopsætning.

## Betalingsflow (takeaway)

1. `POST /api/takeaway/orders` validerer retter, salgssted og tidspunkt, beregner prisen og
   opretter bestilling + linjer (`pending_payment`) og en betaling (`pending`) i én transaktion.
2. `PaymentService.start()` opretter betalingen hos Nets (`POST /v1/payments`) med beløb,
   ordrereference og webhook-URL og returnerer adressen til Nets' betalingsside.
3. Gæsten betaler på Nets' side (kort, Apple Pay eller MobilePay) og sendes tilbage til appen.
4. Både tilbagevenden (`POST /api/takeaway/orders/{id}/verify`) og webhooket
   (`POST /api/payments/webhooks/nets`) kalder `PaymentService.verify(paymentId)`, som:
   - låser betalingen (`SELECT … FOR UPDATE`), returnerer straks, hvis den allerede er `confirmed`
   - henter betalingen hos Nets og tjekker, at reference og reserveret beløb stemmer
   - trækker beløbet (`POST /v1/payments/{id}/charges` med `Idempotency-Key`)
   - sætter betalingen `confirmed` og bestillingen `paid` i samme transaktion
5. Afvist eller annulleret → `failed`; intet svar inden for 10 s → forbliver `pending`, og
   gæsten ser "Betalingen afventer bekræftelse". Fase 1's job for afventende betalinger
   annullerer `pending` betalinger, der er ældre end 15 minutter, og kalder takeaways
   `onPaymentFailed()`, som sætter bestillingen `failed`.
6. Sen bekræftelse: Hvis `verify()` finder en reserveret eller trukket betaling hos Nets, men
   bestillingen allerede er `failed` (fx annulleret af jobbet), sætter den ikke bestillingen til
   `paid`. Den annullerer reservationen (`POST /v1/payments/{id}/cancels`) eller refunderer et
   trukket beløb, sætter betalingen `failed` og logger hændelsen. Gæsten ser "Bestillingen blev
   ikke gennemført, og beløbet er frigivet". Så kan en gæst aldrig blive trukket uden en
   bestilling.
7. Hvis databasen ikke svarer inden for timeouten, rulles transaktionen tilbage, og
   betalingen forbliver `pending` hos os; næste `verify()` (fra webhook, tilbagevenden eller job)
   gør arbejdet færdigt.

## Complexity Tracking

Ingen overtrædelser.

## Afvigelser under implementeringen (2026-12-08)

Implementeringen følger planen med få afvigelser, som er beskrevet med begrundelse i
`docs/prompts/2026-12-08-implement.md` (afsnit "Afvigelser fra plan og tasks"). De vigtigste:
Nets-referencen er betalingens id; `payments` har også `checkout_url` og `charge_id`; udløbsjobbet
verificerer hos Nets før annullering; en testgateway (`PAYMENT_GATEWAY=fake`) bruges til tests og
offline demo; frontendens personale- og adminsider ligger i `app/staff/` og `app/admin/`, og
animationerne bruger React Natives `Animated` i stedet for `react-native-reanimated`.

Efter converge (2026-12-08): `reporting.v_sales` har fået kolonnerne `ordered_at_local`,
`pickup_at_local`, `status` og `status_label` (migration `006_reporting_takeaway_details.js`), og
det nye view `reporting.v_takeaway_lines` har én række pr. ret. Menusiden forvælger det første
ledige afhentningstidspunkt, så gæsten kan gå direkte til betaling (3 trin), og dagens visuelle
udtryk vises kun på ordrebekræftelsen på afhentningsdagen.
