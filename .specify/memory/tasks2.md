---
description: "Task list for fase 2 – takeaway"
---

# Tasks: Fase 2 – Takeaway med forudbetaling og afhentningstidspunkt

**Input**: Design documents from `.specify/memory/` (fase 2-filerne)

**Prerequisites**: [plan2.md](./plan2.md), [spec2.md](./spec2.md), [research.md](../research.md),
[data-model.md](../data-model.md), [quickstart2.md](../quickstart2.md),
[contracts/openapi-takeaway.yaml](./contracts/openapi-takeaway.yaml); fra fase 1: [plan.md](./plan.md)
(afsnittet "Fælles kerne og fase 2"), [tasks.md](./tasks.md) og
[contracts/openapi-core.yaml](./contracts/openapi-core.yaml)

**Tests**: Alle eksisterende testafkrydsninger er nulstillet; gruppens tidligere testresultater
gælder ikke denne selvstændige kodebase. Automatiske tests kræves af Constitution princip 11.

**Sporbarhed (C1)**: Hver task nævner det FR, den løser. Tasks uden FR er infrastruktur, som et
FR eller et princip kræver.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Kan laves parallelt (andre filer, ingen afhængighed af ufærdige tasks)
- **[Story]**: US1–US5 fra spec2.md
- **Fase 1 T0xx**: En task i fase 1's [tasks.md](./tasks.md). Fase 1 ejer den fælles kerne
  (markeret [Kerne] dér), og tasks2 bygger den ikke igen.

## Path Conventions

Webapplikation: `backend/src/`, `backend/tests/`, `backend/migrations/`, `frontend/app/`,
`load/k6/` (se plan2.md).

---

## Phase 1–2: Setup og Foundational (fra fase 1)

**Purpose**: Den fælles kerne bygges kun i fase 1. Fase 2 har derfor ingen egne Setup- eller
Foundational-tasks; T001–T024 er udgået og erstattet af fase 1's [Kerne]-tasks nedenfor.
Numrene T025–T069 i fase 2 er bevaret, så henvisningerne i plan.md stadig passer.

**⚠️ CRITICAL**: Ingen takeaway-historie kan integreres før fase 1's fælles kerne er leveret.
Fase 2 kan udvikles og testes med `FakePaymentGateway`, mens ekstern Nets-konto/HTTPS-verificering afventer.

| Fælles del | Fase 1 tasks | Kræves af fase 2 |
|---|---|---|
| Setup: mapper, package.json, Expo, Compose med healthchecks og timeouts i `.env.example`, lint | T001–T005 | Alle historier |
| Config og db med `statement_timeout`, time, money | T006–T008 | Alle historier |
| Kernemigration `001_core.js` (users, lessees, hubs, outlets, products, prices, payments, staff_outlets) | T009 | Alle historier |
| Auth (401/403), fejlformat, validering med zod `strict()` | T010, T011 | Alle historier |
| `app.js`, Swagger UI, `/api/health`, logning uden tokens | T012 | Alle historier |
| Profil og login (`/api/auth/register`, `/api/auth/login`, `/api/me`) | T013, T023 | US1 |
| Standard-HUB og gæstetype: `PATCH /api/me`, mailbekræftelse, admin-bekræftelse med `POST /api/admin/users/{id}/guest-type` | T047, T048, T053 | US1 (intern pris i T026) |
| HUB'er og salgssteder: `GET /api/hubs`, `GET /api/outlets`; admin-CRUD | T014, T051 | US1, US4 |
| Produkter og priser: `GET /api/products?kind=`, `catalog.priceFor()`; admin-routes for produkter og priser | T024, T052 | US1, US4 |
| Betalingsadapter, Nets, `PaymentService` (inkl. annullering/refundering ved afvist hook), webhook, job for afventende betalinger | T016–T020 | US1, US3 |
| Betalingstest (verify, timeout fra Nets og database, samtidighed) | T015 | US1 |
| Seed (HUB1–3, salgssteder, testbrugere), frontend-klient | T021, T022 | Alle historier |
| Dagens visuelle udtryk | T039, T041 | T040 |
| Import (`historical_sales` med `sales_type`), reporting-skema, `tableau_reader` | T055–T059 | US5 |

**Checkpoint**: Fase 1's T001–T024 og multiplatform/auth-forberedelse T074–T081 er leveret;
takeaway kan starte med FakePaymentGateway. Nets live-test er en separat ekstern afhængighed.

---

## Phase 3: User Story 1 – Gæsten bestiller og betaler takeaway (Priority: P1) 🎯 MVP

**Goal**: Gæsten kan bestille et antal portioner af dagens ret i valgt HUB til et afhentningstidspunkt, betale via Nets
og se en ordrebekræftelse.

**Independent Test**: Bestil to portioner af dagens ret med Fake → bekræftet betaling/ordre; afvist, annulleret,
pending og timeout giver ingen køkkenordre. Nets-testkort er en separat ekstern accepttest.

### Tests for User Story 1 ⚠️

- [ ] T025 [P] [US1] Kontrakttest af menu, slots, create, verify og ordrestatus inkl. `paymentStatus`, `paymentGateway` og `failureReason` mod `contracts/openapi-takeaway.yaml` i `backend/tests/contract/takeaway-guest.test.js`; kontrollér cookie-CSRF kun på mutationer og native bearer-alternativet (FR-009–FR-015, FR-033–FR-036, C7, C8)
- [ ] T026 [P] [US1] Integrationstest af pris: ekstern/intern/ikke bekræftet intern; `price`/`guestType` i body → 400; mere end 20 stk. i alt → 400 i `backend/tests/integration/takeaway-price.test.js` (FR-004, FR-008, SC-008)
- [ ] T027 [P] [US1] Integrationstest af tidspunkter: passeret, efter frist, uden for horisont, ikke et interval, lukket dag; sommer/vintertid i `backend/tests/integration/takeaway-slots.test.js` (FR-005, FR-006, FR-027)
- [ ] T028 [P] [US1] Integrationstest i `backend/tests/integration/takeaway-payment.test.js`: `pending` indtil serververificeret `chargedAmount` + reference; `confirmed` først efter verify; `failed` med `declined|cancelled|expired|amount_mismatch`; timeout forbliver pending; dubleret/samtidig callback giver én betaling; sen charge håndteres sikkert (FR-009–FR-012, SC-002, SC-010–SC-012)
- [ ] T029 [P] [US1] Integrationstest af 401/403 for gæsteendpoints og adgang til andres bestillinger i `backend/tests/integration/takeaway-auth.test.js` (FR-030)

### Implementation for User Story 1

- [ ] T030 [US1] Migration `backend/migrations/004_takeaway.js` (efter fase 1's 001–003): `takeaway` som tilladt værdi i `products.kind`, `daily_takeaway_menu`, `takeaway_settings`, `takeaway_orders` (UNIQUE `payment_id` og (`outlet_id`, `pickup_date`, `daily_number`)), `takeaway_order_lines` (data-model.md)
- [ ] T031 [P] [US1] Opret `backend/src/modules/takeaway/slots.js`: ledige tidspunkter og validering ud fra `takeaway_settings` i dansk tid (FR-005, FR-006, research.md R4)
- [ ] T032 [P] [US1] Opret `backend/src/modules/takeaway/order-number.js`: næste `daily_number` i transaktionen og formatet "T-042" (FR-014, R6)
- [ ] T033 [US1] Opret `backend/src/modules/takeaway/takeaway.service.js`: `getMenu()`, `createOrder()` (validering af retter/salgssted, serverpris via `catalog.priceFor()` (fase 1 T024) ud fra bekræftet gæstetype, linjer, betaling via `PaymentService.start()` med `purpose = 'takeaway'`), `onPaymentConfirmed()` → `paid` og `onPaymentFailed()` → `failed` (FR-003, FR-004, FR-008, FR-009–FR-012)
- [ ] T034 [US1] Opret `backend/src/modules/takeaway/guest.routes.js` med outlets (kun salgssteder med afhentningsopsætning), menu, slots, orders, orders/mine, orders/{id}, orders/{id}/verify og zod-skemaer (FR-003–FR-015)
- [ ] T035 [US1] Flet `contracts/openapi-takeaway.yaml` ind i `backend/openapi.yaml` ved siden af `openapi-core.yaml` (fase 1 T032). Takeaway-kontrakten tilføjer kun nye paths og definerer ikke `/admin/products`, `/admin/prices` eller webhooket igen (FR-032, C8)
- [ ] T036 [US1] Udvid `backend/seed/index.js` med fiktive dagens ret-data og antagne priser samt `takeaway_settings` for kantinerne i HUB1–3 (spec Assumptions, C10)
- [ ] T037 [P] [US1] Opret `frontend/app/(guest)/takeaway/index.tsx`: valg af HUB og afhentningssted (standard-HUB forvalgt), dagens ret og antal portioner (trin 1) (FR-003, FR-004, FR-005)
- [ ] T038 [P] [US1] Opret `frontend/app/(guest)/takeaway/time.tsx`: dag og tidspunkt med første ledige forvalgt (trin 2) (FR-005, FR-007)
- [ ] T039 [US1] Opret `frontend/app/(guest)/takeaway/pay.tsx` med fælles `PaymentService` og gatewayklassifikation; start eksisterende Nets Embedded Checkout, brug platformens sikre return route/resume og vis pending indtil backend verify (trin 3–4) (FR-007, FR-009–FR-014, FR-033–FR-036)
- [ ] T040 [US1] Opret `frontend/app/(guest)/takeaway/[orderId].tsx`: ordrebekræftelse med "Testbetaling", T-nummer, retter, beløb, sted, tid og dagens visuelle udtryk fra fase 1 (`DailyThemePattern`, fase 1 T039 og T041) (FR-013, FR-014, C3)
- [ ] T041 [US1] Opret `frontend/app/(guest)/takeaway/mine.tsx`: kommende/tidligere bestillinger med ordrestatus og særskilt paymentStatus; vis “Ikke gennemført” for declined/cancelled/expired (FR-015, FR-036)
- [ ] T042 [US1] Tæl trinene i flowet og notér resultatet i `.specify/quickstart2.md` (SC-001)

**Checkpoint**: US1 kan demonstreres med Fake; Nets-testkort demonstreres først efter ekstern
testkonto/HTTPS-opgaverne i fase 1 og T067.

---

## Phase 4: User Story 2 – Køkkenet ser betalte bestillinger (Priority: P1)

**Goal**: Personalet ser kun betalte bestillinger for deres salgssted og dag samt en
produktionsliste.

**Independent Test**: To betalte og én afvist bestilling → kun de to vises, og summen pr. ret er
rigtig.

### Tests for User Story 2 ⚠️

- [ ] T043 [P] [US2] Kontrakttest af `GET /api/staff/takeaway/orders` og `/production` i `backend/tests/contract/takeaway-staff.test.js`
- [ ] T044 [P] [US2] Integrationstest: kun `paid`/`ready`/`handed_out`/`not_collected` vises; sortering; produktionsliste = sum af betalte; staff for andet salgssted → 403; gæst → 403; ETag/304 i `backend/tests/integration/takeaway-staff-list.test.js` (FR-017, FR-018, FR-022, SC-004)

### Implementation for User Story 2

- [ ] T045 [US2] Tilføj `listForStaff()` og `production()` i `backend/src/modules/takeaway/takeaway.service.js` (FR-017, FR-018)
- [ ] T046 [US2] Opret `backend/src/modules/takeaway/staff.routes.js` med rollekontrol og `staff_outlets`-tjek samt ETag (FR-019, FR-022)
- [ ] T047 [US2] Udvid seed med en personalekonto pr. HUB i `staff_outlets` (C10)
- [ ] T048 [P] [US2] Opret `frontend/app/(staff)/takeaway/index.tsx`: oversigt pr. salgssted og dag, polling hvert 10. s, tablet-layout; komponenttest med falske timere viser, at en ny betalt bestilling vises inden for 30 s (FR-017, FR-019, FR-031, SC-003, research.md R5)
- [ ] T049 [P] [US2] Opret `frontend/app/(staff)/takeaway/production.tsx`: antal pr. ret for dagen og pr. tidspunkt, valg af kommende dag (FR-018)

**Checkpoint**: MVP (US1 + US2) er færdig.

---

## Phase 5: User Story 3 – Klar og udleveret (Priority: P2)

**Goal**: Personalet markerer klar og udleveret; ikke hentede bestillinger bliver "Ikke afhentet".

**Independent Test**: Klar → udleveret; nyt "udleveret" → 409; job sætter gamle betalte
bestillinger til `not_collected`.

### Tests for User Story 3 ⚠️

- [ ] T050 [P] [US3] Integrationstest: `ready`, `handed-out`, dobbelt og samtidig `handed-out` → én udlevering og 409 i `backend/tests/integration/takeaway-status.test.js` (FR-020)
- [ ] T051 [P] [US3] Integrationstest i `backend/tests/integration/takeaway-expiry.test.js`: `paid`/`ready` efter afhentningstid → `not_collected`; kun verificeret Nets-cancel/expiry fra fase 1 T020 giver payment `failed/expired` og order `failed`; ukendt resultat forbliver pending; gentagne kørsler idempotente (FR-021, R6)

### Implementation for User Story 3

- [ ] T052 [US3] Tilføj `markReady()` og `markHandedOut()` med betinget `UPDATE` i `backend/src/modules/takeaway/takeaway.service.js` og routes i `staff.routes.js` (FR-020)
- [ ] T053 [US3] Opret `backend/src/modules/takeaway/expiry-job.js`, der kun sætter `paid`/`ready`-bestillinger efter dagens afhentningstid til `not_collected`, og start det fra `backend/src/server.js` hvert 5. minut. Afventende betalinger håndteres af fase 1's job (T020) via `onPaymentFailed()` (FR-021, R6)
- [ ] T054 [US3] Tilføj knapperne "Klar" og "Udleveret" og søgning på T-nummer/navn i `frontend/app/(staff)/takeaway/index.tsx` (FR-016, FR-020)
- [ ] T055 [US3] Vis status "Klar til afhentning", "Udleveret" og "Ikke afhentet" i `frontend/app/(guest)/takeaway/mine.tsx` og `[orderId].tsx` (FR-015)

**Checkpoint**: US1–US3 virker hver for sig.

---

## Phase 6: User Story 4 – Admin vedligeholder menu, priser og tider (Priority: P3)

**Goal**: Admin ændrer takeaway-retter, priser og afhentningsopsætning uden udvikler.

**Independent Test**: Deaktivér en ret og ændr HUB3's tider → næste bestilling bruger dem;
betalte bestillinger er uændrede.

### Tests for User Story 4 ⚠️

- [ ] T056 [P] [US4] Integrationstest: produkt/pris/indstillinger som admin; gæst og staff → 403; prisændring ændrer ikke betalte linjer; deaktiveret ret i kurv → 409 i `backend/tests/integration/takeaway-admin.test.js` (FR-023, FR-024)

### Implementation for User Story 4

- [ ] T057 [US4] Tilføj vedligeholdelse af dagens ret pr. HUB og dato i `backend/src/modules/takeaway/admin.routes.js`, og genbrug fælles prisarkitektur (FR-023)
- [ ] T058 [US4] Opret `PUT /api/admin/outlets/{id}/takeaway-settings` i `backend/src/modules/takeaway/admin.routes.js` med validering (start < slut, interval 5–60) (FR-024)
- [ ] T059 [P] [US4] Opret `frontend/app/(admin)/takeaway-products.tsx` og `frontend/app/(admin)/takeaway-settings.tsx` (FR-023, FR-024, FR-025)

**Checkpoint**: Admin kan ændre takeaway-retter, salgssteder og slots uden at ændre allerede gemte priser.

---

## Phase 7: User Story 5 – Takeaway i datagrundlaget til Tableau (Priority: P3)

**Goal**: Takeaway fra appen og fra kassedata kan ses pr. HUB og gæstetype i Tableau.

**Independent Test**: Testbestillinger + import af september → udtrækket viser takeaway med HUB;
september afstemmer 1.128 stk. / 45.100 kr.

### Tests for User Story 5 ⚠️

- [ ] T060 [P] [US5] Integrationstest af import: takeaway-linjer markeres `takeaway`, HUB udledes af varetitel ellers NULL, september = 1128 stk. og 4.510.000 øre, gentaget import giver ingen dubletter, appdata ændres ikke i `backend/tests/integration/import-takeaway.test.js` (FR-029, SC-007)
- [ ] T061 [P] [US5] Integrationstest: `reporting.v_sales` indeholder appens takeaway med alle felter; `tableau_reader` kan ikke skrive i `backend/tests/integration/reporting-view.test.js` (FR-026, FR-028, SC-006)

### Implementation for User Story 5

- [ ] T062 [US5] Migration `backend/migrations/005_reporting_takeaway.js`: `takeaway` som tilladt værdi i `historical_sales.sales_type` (kolonnen oprettes af fase 1 T057), ny kolonne `pickup_hub_id`; genskab `reporting.v_sales` med takeaway-rækker; `GRANT SELECT` til `tableau_reader` (FR-026, FR-028)
- [ ] T063 [US5] Udvid fase 1's import (`ExcelExportImportAdapter` og `import.service.js`, T058 og T059) til at læse arket *PLU rapport Take Away Specialities* og udlede HUB med `HUB ?([123])` (FR-029, research.md R8)

**Checkpoint**: Fase 2's salgsdata indgår i det fælles Tableau-rapportgrundlag med read-only adgang.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T064 [P] Opret `load/k6/takeaway.js` (30 iterationer/min i 5 min, p95 < 2000 ms) og kør den; gem rapporten i `docs/test/k6-takeaway.md` (SC-005, C4)
- [ ] T065 [P] Gennemgå takeaway-fejlbeskeder i `frontend/app/(guest)/takeaway/` og `frontend/app/(staff)/takeaway/`; registrér dansk tekst og mobil/tablet-resultat i `docs/test/platform-review.md` (FR-031, C4)
- [ ] T066 [P] Gennemgå logs fra `backend/src/modules/takeaway/` og frontend for tokens, cookies, person- og betalingsdata; dokumentér fund i `docs/test/security-review.md` (C7)
- [ ] T067 EKSTERN AFHÆNGIGHED (Nets-konto/HTTPS): Gennemfør `.specify/quickstart2.md` testkortflow på iPhone/PWA og mål køkkenvisning; dokumentér kun faktisk afprøvede gateway/statusresultater i `docs/test/nets-demo.md`; Fake-forløbet kan afprøves uafhængigt mens adgang afventer (SC-003, C2, C10, C11, research.md R1–R2)
- [ ] T068 Opdatér `README.md` med takeaway-demoforløb, `PAYMENT_GATEWAY=nets_test|fake`, lokale Nets-secret-forudsætninger og HTTPS-krav uden at indsætte hemmeligheder; fasthold at rigtige betalinger og appbutikspublicering er ude af scope (SC-014, C7, C10, C12)
- [ ] T069 Opdatér `docs/prompts/2026-12-07-plan-tasks-fase2.md` med gruppens egne valg og synkronisér `.specify/memory/spec2.md`, `plan2.md` og `tasks2.md`, hvis krav ændres (Constitution 13)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Fase 1's kerne-, auth- og multiplatformtasks** (T001–T024 samt US6 T074–T081 i tasks.md) →
  takeaway-historiernes delte backend/client. Nets-live-test er ekstern; Fake muliggør integration.
- **US1** er forudsætning for **US2** (der skal være betalte bestillinger at vise) og **US3**.
- **US4** kan laves parallelt med US2/US3 efter T030 (tabellerne).
- **US4** kræver også fase 1 T051 og T052.
- **US5** kræver T030 samt fase 1's import og reporting (T055–T059).
- **Native return-test** kræver fase 1 T074–T080; distribution forbliver uden for scope. Nets-retur-
  end-to-end kræver fase 1 T082–T084 og kan ikke erstattes af Fake-testen.
- **Polish** efter de ønskede historier.

### Within Each User Story

- Tests skrives og fejler før implementering.
- Migration → service → routes → frontend.

### Parallel Opportunities

- Alle tests markeret [P] i en historie kan skrives samtidigt.
- Frontend-tasks (T037/T038, T048/T049) kan laves parallelt med backend, når kontrakten (T035) er
  flettet, fordi kontrakten er aftalen mellem dem (C8).
- Med 5 i gruppen: én på US1-backend, én på US1-frontend, én på US2, én på US4, én på US5.

## Parallel Example: User Story 1

```bash
# Tests samtidigt:
T026 takeaway-price.test.js
T027 takeaway-slots.test.js
T028 takeaway-payment.test.js
T029 takeaway-auth.test.js

# Når T030 og T033 er færdige, frontend samtidigt:
T037 (guest)/takeaway/index.tsx
T038 (guest)/takeaway/time.tsx
```

## Implementation Strategy

### MVP First (US1 + US2)

1. Fase 1's kerne-tasks (Phase 1–2-tabellen).
2. US1 → demonstrér med Fake; Nets-testkortvalidering følger ekstern konto-/HTTPS-opgave.
3. US2 → validér, at køkkenet kun ser betalte bestillinger.
4. **Stop og demonstrér** (`quickstart2.md`, afsnit 3, punkt 1–5).

### Incremental Delivery

1. MVP (US1 + US2).
2. + US3 (status og "Ikke afhentet").
3. + US4 (admin) og US5 (Tableau) parallelt.
4. Polish: k6, demo, README.

### Tidsplan frem mod 16/12

Med aflevering 16/12 kl. 12 bør MVP være klar senest 11/12, så 12.–14/12 kan bruges på US3–US5,
k6 og demoen på iPhone.

---

## Phase 9: Convergence

Tilføjet af `/speckit-converge` 2026-12-08. Den åbne T067 (Nets-demo) gælder stadig og er ikke
gentaget her. Numrene fortsætter efter T069.

- [ ] T070 EKSTERN AFHÆNGIGHED (gruppens input): Udfyld "Egne ændringer" i `docs/prompts/2026-12-07-specify-fase2.md` og `docs/prompts/2026-12-07-plan-tasks-fase2.md` med gruppens egne valg og fravalg (Constitution 13)
- [ ] T071 Migration `backend/migrations/006_reporting_takeaway_details.js`: udvid `reporting.v_sales` med `ordered_at_local`, `pickup_at_local` og `status` (fx Udleveret, Ikke afhentet, Betalt; "Ukendt" for historiske data) som i data-model.md, og tilføj `reporting.v_takeaway_lines` med én række pr. ret (bestilling, HUB, salgssted, gæstetype, produkt, antal, beløb i øre, status); `GRANT SELECT` til `tableau_reader`; test først i `backend/tests/integration/reporting-view.test.js`, at en "Ikke afhentet" og en "Udleveret" bestilling kan skelnes, og at linjerne summerer til bestillingens beløb; opdatér `docs/tableau/README.md` per FR-021, FR-026, FR-028, SC-006, US5/AC1 (partial)
- [ ] T072 Vis kun dagens visuelle udtryk på en ordrebekræftelse, hvis afhentningsdagen er i dag (dansk tid), så en bestilling fra en tidligere dag ikke ligner en fra i dag; ret `toOrderDto` i `backend/src/modules/takeaway/takeaway.service.js` og teksten i `frontend/app/(guest)/takeaway/[orderId].tsx`; test i `backend/tests/integration/takeaway-payment.test.js` per FR-014, Constitution 3 (partial)
- [ ] T073 Lad gæsten springe trin 2 over: vis det forudvalgte første ledige afhentningstidspunkt på menusiden `frontend/app/(guest)/takeaway/index.tsx` med en knap direkte til betaling og et link til at ændre tiden; opdatér trintællingen i `.specify/quickstart2.md` per FR-007, SC-001
- [ ] T085 [P] [US1] Udvid `backend/tests/integration/takeaway-auth.test.js` til delt profil/standard-HUB/gæstetype, cookie-CSRF/Origin, native bearer, logout-sessionrevokering og rolleadgang; genbrug fase 1's auth-sessionimplementation uden at oprette et nyt login (FR-001, FR-002, FR-030, FR-034, SC-015)
- [ ] T086 [P] [US1] Udvid `backend/tests/contract/takeaway-guest.test.js` til verificerede return semantics, `pending|confirmed|failed`, `failureReason` og gateway `nets_test|fake` i `backend/tests/contract/` (FR-009–FR-014, FR-033–FR-036)
- [ ] T087 [US1] Tilføj UI-mapping af `paymentStatus` + `failureReason` i `frontend/app/(guest)/takeaway/`; brug dansk afventende/afvist/annulleret/udløbet tekst og vis kun ordrebekræftelse efter confirmed fra API (FR-010, FR-014–FR-015, SC-010–SC-012)
- [ ] T088 [P] [US2] Tilføj tabletbrowser-kompatibilitetstest for køkkenets tablet-layout og 10-sekunders API-refresh i `frontend/tests/takeaway-kitchen.test.tsx`; verificér at personalet kan finde ordrer, læse produktionssummer og opdatere status, og at kun bekræftede ordrebetalinger vises (FR-017–FR-020, SC-003–SC-004, SC-013)
- [ ] T089 [P] [US5] Tilføj integrationstest i `backend/tests/integration/reporting-view.test.js` for fælles frokost/takeaway `reporting.v_sales`, `source`, `is_test`, gateway/statusfelter og read-only `tableau_reader` (FR-026–FR-029, SC-006–SC-007)
- [ ] T090 [US1] Verificér at takeaway-retur bruger Expo Router/deep link eller verified app link fra fase 1 og samme backendstatus-endpoint; dokumentér PWA fallback i `.specify/quickstart2.md` (FR-033–FR-036, SC-009–SC-012)
- [ ] T091 [P] Kør syntaks-/kontrakttjek af `contracts/openapi-core.yaml` + `contracts/openapi-takeaway.yaml` og dokumentér resultater/afvigelser i `docs/test/api-contracts.md`; kontrollér cookie- eller bearer-auth på læsekald samt cookie+CSRF eller bearer på mutationer; udfør først efter kontrakterne er flettet i backend (C7, C8)

### Justering efter virksomhedsafklaring 10. december 2026

- [ ] T094 Tilpas fase 2-kontrakt og datamodel til én dagens ret pr. HUB og dag, én ordrelinje med portionsantal samt afhentning i HUB1–3-kantinerne; bevar ordresnapshot og eksisterende status- og rapporteringskrav.
- [ ] T095 Afklar takeaway-priser, bestillingsfrister, menukilde og om en intern gæst må betale for eksterne gæster. Indtil da er priser, frister og menuer fiktive antagelser; betaling for andre er ikke et krav.
- [ ] T096 Justér tests og køkkenoversigt til antal portioner pr. HUB, dag og tidspunkt; vis kun verificeret betalte bestillinger.

Ældre opgaver om flere forskellige retter eller katalogudvidelse fortolkes efter T094–T096; de kræver ikke et produktkatalog til gæsten. Lokal POC-status er dokumenteret i afsnittet nedenfor.

### Lokal status 11. december 2026

Den ældre opgavetekst ovenfor beskriver et større katalog og er ikke dokumentation for gennemført arbejde. Følgende afgrænsede POC-kontrol er udført i isoleret testdatabase med Fake:

- [x] Additiv datamodel og fiktiv konfiguration pr. HUB, historiske snapshots og separat rapporteringsview.
- [x] Backendvalidering af portioner, tidspunkt og pris, idempotens, serververifikation og egen historik.
- [x] Afvist og afventende betaling giver ikke betalt ordre; gentagen bekræftelse giver ikke dublet.
- [x] Køkkenets adgangskontrol, kun bekræftede ordrer og statusovergang betalt → klar → afhentet.
- [x] Mobilbrowser: registrering, valg af HUB2, to portioner, tidspunkt, Fake-betaling og ordrebekræftelse.
- [ ] Manuel Nets Sandbox-takeawaytest og native iOS/Android-test.
- [ ] Samlet automatiseret kontraktkontrol og endelig regression samt eventuelle øvrige ikke-verificerede ældre opgaver.

T094–T096 er afgrænset af ovenstående og forbliver åbne, indtil dokumentation, manuelle afklaringer og alle relevante accepttests er fuldt verificeret.

### Kombineret køb og navigation

- [x] Isoleret mobilbrowsertest: navigation og forside til takeaway samt kombineret Fake-køb ved Kayīs.
- [x] Isoleret backendtest: serverberegnet total, ugyldig pris/antal/tid, gentagelser, separat ordre og frokostbilletter efter verificering.
- [ ] Manuel samlet betaling med Nets Sandbox-testkort og gennemgang på fysisk iOS/Android.

### Visuel kontrol

- [x] Isoleret mobilbrowsertest af automatisk bevægelse på aktiv frokost- og takeaway-bekræftelse og klik på frokostskærmen.
- [x] Serverkontrol af takeaway-status og fravær af aktivt tema efter afhentning.
- [ ] Manuel visuel kontrol på fysisk iOS og Android samt genbrugstest med optagelse og berøring på forskellige enheder.

### POC-afslutning
- [ ] Verificér genoptagelse og sikker annullering i Nets Sandbox efter en afvist korttransaktion samt nyt forsøg.
- [ ] Verificér profilens aktive og kommende kort, kvitteringer og køkkenoversigten i mobilbrowser med repræsentative køb.
- [x] Test serverens afvisning, annullering, timeout, ukendt status og beløbskontrol med målrettede enhedstests.
- [x] Test genoptagelsesoplysninger, sikker annullering og nyt forsøg med FakePaymentGateway mod isoleret testdatabase.
- [x] Test betalte køkkenordrer, adgangskontrol og gyldige statusskift i isoleret testdatabase.
