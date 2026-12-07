---
description: "Task list for fase 2 – takeaway"
---

# Tasks: Fase 2 – Takeaway med forudbetaling og afhentningstidspunkt

**Input**: Design documents from `.specify/memory/` (fase 2-filerne)

**Prerequisites**: [plan2.md](./plan2.md), [spec2.md](./spec2.md), [research.md](../research.md),
[data-model.md](../data-model.md), [quickstart2.md](../quickstart2.md),
[contracts/openapi-takeaway.yaml](./contracts/openapi-takeaway.yaml)

**Tests**: Med. Constitution princip 11 kræver automatiske tests for betalingsreglerne, og
princip 2, 5 og 7 beskriver dem. Testene skrives før implementeringen i hver historie og skal
fejle først.

**Sporbarhed (C1)**: Hver task nævner det FR, den løser. Tasks uden FR er infrastruktur, som et
FR eller et princip kræver.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Kan laves parallelt (andre filer, ingen afhængighed af ufærdige tasks)
- **[Story]**: US1–US5 fra spec2.md

## Path Conventions

Webapplikation: `backend/src/`, `backend/tests/`, `backend/migrations/`, `frontend/app/`,
`load/k6/` (se plan2.md).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Projektets skelet. **Spring over** de tasks, fase 1 allerede har lavet.

- [ ] T001 Opret mappestrukturen fra plan2.md (`backend/`, `frontend/`, `load/k6/`) og `.gitignore` med `.env`
- [ ] T002 Initialisér `backend/package.json` med Express 5, pg, node-pg-migrate, zod, swagger-ui-express, yaml, jsonwebtoken, bcrypt, pino, vitest, supertest
- [ ] T003 [P] Initialisér Expo-projekt med Expo Router og web/PWA-output i `frontend/`
- [ ] T004 [P] Opret `docker-compose.yml` med `web`, `api`, `db` (healthchecks) og `k6` (profil `load`), samt `.env.example` med `PAYMENT_GATEWAY`, `NETS_SECRET_KEY`, `NETS_CHECKOUT_KEY`, `NETS_WEBHOOK_AUTH`, `NETS_TIMEOUT_MS=10000`, `JWT_SECRET`, `DATABASE_URL`
- [ ] T005 [P] Konfigurér ESLint og Prettier i `backend/` og `frontend/`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Fælles kerne for frokost og takeaway. **Spring over** de tasks, fase 1 allerede har
lavet, men tjek at de opfylder constitution 2.0.0 (ingen QR-afhængigheder i betalingen).

**⚠️ CRITICAL**: Ingen user story kan begynde, før denne fase er færdig.

- [ ] T006 Opret `backend/src/config.js` (miljøvariabler pr. miljø) og `backend/src/db/index.js` med pool og `withTransaction()` (C9, C10)
- [ ] T007 [P] Opret `backend/src/lib/time.js` (UTC ↔ `Europe/Copenhagen`) med unit test af 11.30 i sep. og okt. 2026 i `backend/tests/unit/time.test.js` (FR-027, C5)
- [ ] T008 [P] Opret `backend/src/lib/money.js` (øre-heltal, formatering "40,00 kr.") (C9)
- [ ] T009 Migration `backend/migrations/001_core.js`: `users`, `hubs`, `outlets`, `products` (med `kind`), `prices`, `payments` (UNIQUE `gateway_payment_id`, `purpose`, `method_simulated`, `source`, `is_test`), `staff_outlets` (data-model.md)
- [ ] T010 [P] Opret `backend/src/middleware/auth.js` (JWT, roller guest/staff/admin, 401/403) og `backend/src/middleware/errors.js` (fælles fejlformat med dansk `message`) (FR-030, C7, C8)
- [ ] T011 [P] Opret `backend/src/middleware/validate.js` med zod `strict()` → 400 (C5, C7)
- [ ] T012 Opret `backend/src/adapters/payment-gateway/PaymentGateway.js` (interface: `createPayment`, `getPayment`, `charge`, `cancel`) og `FakePaymentGateway.js` med styrbare udfald (godkendt, afvist, annulleret, afventer, timeout) (C8, C11)
- [ ] T013 Opret `backend/src/adapters/payment-gateway/NetsGateway.js` mod Nets testmiljø (research.md R1) med timeout fra config og `Idempotency-Key` på charge (C2, C10)
- [ ] T014 Opret `backend/src/modules/payments/payment.service.js` med `start()` og `verify()` (rækkelås, tjek af reference og beløb hos Nets, charge, `confirmed` + callback i samme transaktion) og `onConfirmed`-hook pr. `purpose` (C2, C9)
- [ ] T015 Opret `backend/src/modules/payments/webhook.routes.js` (`POST /api/payments/webhooks/nets`, tjek af Authorization, kalder kun `verify()`) (C2)
- [ ] T016 Opret `backend/src/app.js` med routes, Swagger UI på `/api/docs` ud fra `backend/openapi.yaml`, healthcheck `/api/health` og pino-logning uden tokens (C7, C8, C10)
- [ ] T017 Opret `backend/seed/index.js` med HUB1–3, alle salgssteder, testbrugere for hver rolle og gæstetype (C10)
- [ ] T018 [P] Opret `frontend/src/api/client.ts` (fetch med token, danske fejlbeskeder fra `message`) og fælles login-flow i `frontend/app/login.tsx` (FR-001, FR-031)
- [ ] T019 [P] Integrationstest `backend/tests/integration/payments-verify.test.js`: verificering, afvist, annulleret, afventende, timeout og 10 samtidige `verify()` → én `confirmed` (C2, C11)

**Checkpoint**: Login, stamdata og betaling via adapteren virker; user stories kan starte.

---

## Phase 3: User Story 1 – Gæsten bestiller og betaler takeaway (Priority: P1) 🎯 MVP

**Goal**: Gæsten kan bestille en eller flere retter til et afhentningstidspunkt, betale via Nets
og se en ordrebekræftelse.

**Independent Test**: Bestil 2 retter til et tidspunkt i dag, betal med testkort → bekræftelse;
afvis/annullér → ingen betalt bestilling.

### Tests for User Story 1 ⚠️

- [ ] T020 [P] [US1] Kontrakttest af `POST /api/takeaway/orders`, `GET /api/takeaway/menu`, `GET /api/takeaway/slots`, `POST /api/takeaway/orders/{id}/verify` mod `contracts/openapi-takeaway.yaml` i `backend/tests/contract/takeaway-guest.test.js`
- [ ] T021 [P] [US1] Integrationstest af pris: ekstern/intern/ikke bekræftet intern; `price`/`guestType` i body → 400 i `backend/tests/integration/takeaway-price.test.js` (FR-008, SC-008)
- [ ] T022 [P] [US1] Integrationstest af tidspunkter: passeret, efter frist, uden for horisont, ikke et interval, lukket dag; sommer/vintertid i `backend/tests/integration/takeaway-slots.test.js` (FR-005, FR-006, FR-027)
- [ ] T023 [P] [US1] Integrationstest af betaling: godkendt → `paid`; afvist/annulleret → `failed`; afventende/timeout → `pending_payment`; gentagne og samtidige bekræftelser → én bestilling; fejl midt i bekræftelsen ruller tilbage i `backend/tests/integration/takeaway-payment.test.js` (FR-009–FR-012, SC-002)
- [ ] T024 [P] [US1] Integrationstest af 401/403 for gæsteendpoints og adgang til andres bestillinger i `backend/tests/integration/takeaway-auth.test.js` (FR-030)

### Implementation for User Story 1

- [ ] T025 [US1] Migration `backend/migrations/002_takeaway.js`: `product_outlets`, `takeaway_settings`, `takeaway_orders` (UNIQUE `payment_id` og (`outlet_id`, `pickup_date`, `daily_number`)), `takeaway_order_lines` (data-model.md)
- [ ] T026 [P] [US1] Opret `backend/src/modules/takeaway/slots.js`: ledige tidspunkter og validering ud fra `takeaway_settings` i dansk tid (FR-005, FR-006, research.md R4)
- [ ] T027 [P] [US1] Opret `backend/src/modules/takeaway/order-number.js`: næste `daily_number` i transaktionen og formatet "T-042" (FR-014, R6)
- [ ] T028 [US1] Opret `backend/src/modules/takeaway/takeaway.service.js`: `getMenu()`, `createOrder()` (validering af retter/salgssted, serverpris ud fra bekræftet gæstetype, linjer, betaling via `PaymentService.start()`), `onPaymentConfirmed()` → `paid` (FR-003, FR-004, FR-008, FR-009–FR-012)
- [ ] T029 [US1] Opret `backend/src/modules/takeaway/guest.routes.js` med menu, slots, orders, orders/mine, orders/{id}, orders/{id}/verify og zod-skemaer (FR-003–FR-015)
- [ ] T030 [US1] Flet `contracts/openapi-takeaway.yaml` ind i `backend/openapi.yaml` (C8)
- [ ] T031 [US1] Udvid `backend/seed/index.js` med takeaway-retterne fra kassedataene, priser (4.000 øre for begge gæstetyper), `product_outlets` og `takeaway_settings` for HUB1–3 (spec Assumptions, C10)
- [ ] T032 [P] [US1] Opret `frontend/app/(guest)/takeaway/index.tsx`: menu og kurv med antal (trin 1) (FR-003, FR-004)
- [ ] T033 [P] [US1] Opret `frontend/app/(guest)/takeaway/time.tsx`: dag og tidspunkt med første ledige forvalgt (trin 2) (FR-005, FR-007)
- [ ] T034 [US1] Opret `frontend/app/(guest)/takeaway/pay.tsx`: betalingsmetode, "Betal" → Nets' side, retur → `verify`, visning af "afventer" (trin 3–4) (FR-007, FR-009, FR-010)
- [ ] T035 [US1] Opret `frontend/app/(guest)/takeaway/[orderId].tsx`: ordrebekræftelse med "Testbetaling", T-nummer, retter, beløb, sted, tid og dagens visuelle udtryk fra fase 1 (FR-014, C3)
- [ ] T036 [US1] Opret `frontend/app/(guest)/takeaway/mine.tsx`: kommende og tidligere bestillinger med status (FR-015)
- [ ] T037 [US1] Tæl trinene i flowet og notér resultatet i `.specify/quickstart2.md` (SC-001)

**Checkpoint**: US1 kan demonstreres alene mod Nets testmiljø.

---

## Phase 4: User Story 2 – Køkkenet ser betalte bestillinger (Priority: P1)

**Goal**: Personalet ser kun betalte bestillinger for deres salgssted og dag samt en
produktionsliste.

**Independent Test**: To betalte og én afvist bestilling → kun de to vises, og summen pr. ret er
rigtig.

### Tests for User Story 2 ⚠️

- [ ] T038 [P] [US2] Kontrakttest af `GET /api/staff/takeaway/orders` og `/production` i `backend/tests/contract/takeaway-staff.test.js`
- [ ] T039 [P] [US2] Integrationstest: kun `paid`/`ready`/`handed_out`/`not_collected` vises; sortering; produktionsliste = sum af betalte; staff for andet salgssted → 403; gæst → 403; ETag/304 i `backend/tests/integration/takeaway-staff-list.test.js` (FR-017, FR-018, FR-022, SC-004)

### Implementation for User Story 2

- [ ] T040 [US2] Tilføj `listForStaff()` og `production()` i `backend/src/modules/takeaway/takeaway.service.js` (FR-017, FR-018)
- [ ] T041 [US2] Opret `backend/src/modules/takeaway/staff.routes.js` med rollekontrol og `staff_outlets`-tjek samt ETag (FR-019, FR-022)
- [ ] T042 [US2] Udvid seed med en personalekonto pr. HUB i `staff_outlets` (C10)
- [ ] T043 [P] [US2] Opret `frontend/app/(staff)/takeaway/index.tsx`: oversigt pr. salgssted og dag, polling hvert 10. s, tablet-layout (FR-017, FR-019, FR-031, research.md R5)
- [ ] T044 [P] [US2] Opret `frontend/app/(staff)/takeaway/production.tsx`: antal pr. ret for dagen og pr. tidspunkt, valg af kommende dag (FR-018)

**Checkpoint**: MVP (US1 + US2) er færdig.

---

## Phase 5: User Story 3 – Klar og udleveret (Priority: P2)

**Goal**: Personalet markerer klar og udleveret; ikke hentede bestillinger bliver "Ikke afhentet".

**Independent Test**: Klar → udleveret; nyt "udleveret" → 409; job sætter gamle betalte
bestillinger til `not_collected`.

### Tests for User Story 3 ⚠️

- [ ] T045 [P] [US3] Integrationstest: `ready`, `handed-out`, dobbelt og samtidig `handed-out` → én udlevering og 409 i `backend/tests/integration/takeaway-status.test.js` (FR-020)
- [ ] T046 [P] [US3] Integrationstest af jobbet: `paid`/`ready` efter dagens afhentningstid → `not_collected`; `pending` > 15 min → annulleret hos (fake) Nets og `failed`; idempotent ved to kørsler i `backend/tests/integration/takeaway-expiry.test.js` (FR-021, R6)

### Implementation for User Story 3

- [ ] T047 [US3] Tilføj `markReady()` og `markHandedOut()` med betinget `UPDATE` i `backend/src/modules/takeaway/takeaway.service.js` og routes i `staff.routes.js` (FR-020)
- [ ] T048 [US3] Opret `backend/src/modules/takeaway/expiry-job.js` og start det fra `backend/src/server.js` hvert 5. minut (FR-021, R6)
- [ ] T049 [US3] Tilføj knapperne "Klar" og "Udleveret" og søgning på T-nummer/navn i `frontend/app/(staff)/takeaway/index.tsx` (FR-016, FR-020)
- [ ] T050 [US3] Vis status "Klar til afhentning", "Udleveret" og "Ikke afhentet" i `frontend/app/(guest)/takeaway/mine.tsx` og `[orderId].tsx` (FR-015)

**Checkpoint**: US1–US3 virker hver for sig.

---

## Phase 6: User Story 4 – Admin vedligeholder menu, priser og tider (Priority: P3)

**Goal**: Admin ændrer takeaway-retter, priser og afhentningsopsætning uden udvikler.

**Independent Test**: Deaktivér en ret og ændr HUB3's tider → næste bestilling bruger dem;
betalte bestillinger er uændrede.

### Tests for User Story 4 ⚠️

- [ ] T051 [P] [US4] Integrationstest: produkt/pris/indstillinger som admin; gæst og staff → 403; prisændring ændrer ikke betalte linjer; deaktiveret ret i kurv → 409 i `backend/tests/integration/takeaway-admin.test.js` (FR-023, FR-024)

### Implementation for User Story 4

- [ ] T052 [US4] Udvid `backend/src/modules/catalog/` med `kind=takeaway`, `outletIds` og prisperioder (`POST /api/admin/prices` afslutter den gamle pris) (FR-023)
- [ ] T053 [US4] Opret `PUT /api/admin/outlets/{id}/takeaway-settings` i `backend/src/modules/takeaway/admin.routes.js` med validering (start < slut, interval 5–60) (FR-024)
- [ ] T054 [P] [US4] Opret `frontend/app/(admin)/takeaway-products.tsx` og `frontend/app/(admin)/takeaway-settings.tsx` (FR-023, FR-024, FR-025)

---

## Phase 7: User Story 5 – Takeaway i datagrundlaget til Tableau (Priority: P3)

**Goal**: Takeaway fra appen og fra kassedata kan ses pr. HUB og gæstetype i Tableau.

**Independent Test**: Testbestillinger + import af september → udtrækket viser takeaway med HUB;
september afstemmer 1.128 stk. / 45.100 kr.

### Tests for User Story 5 ⚠️

- [ ] T055 [P] [US5] Integrationstest af import: takeaway-linjer markeres `takeaway`, HUB udledes af varetitel ellers NULL, september = 1128 stk. og 4.510.000 øre, gentaget import giver ingen dubletter, appdata ændres ikke i `backend/tests/integration/import-takeaway.test.js` (FR-029, SC-007)
- [ ] T056 [P] [US5] Integrationstest: `reporting.v_sales` indeholder appens takeaway med alle felter; `tableau_reader` kan ikke skrive i `backend/tests/integration/reporting-view.test.js` (FR-026, FR-028, SC-006)

### Implementation for User Story 5

- [ ] T057 [US5] Migration `backend/migrations/003_reporting_takeaway.js`: `historical_sales.sales_type` og `pickup_hub_id`; genskab `reporting.v_sales` med takeaway; `GRANT SELECT` til `tableau_reader` (FR-026, FR-028)
- [ ] T058 [US5] Udvid `backend/src/modules/import/` til at læse arket *PLU rapport Take Away Specialities* og udlede HUB med `HUB ?([123])` (FR-029, research.md R8)

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T059 [P] Opret `load/k6/takeaway.js` (30 iterationer/min i 5 min, p95 < 2000 ms) og kør den; gem rapporten i `docs/test/k6-takeaway.md` (SC-005, C4)
- [ ] T060 [P] Gennemgå alle danske fejlbeskeder for takeaway: hvad gik galt, og hvad gør brugeren nu (FR-031, C4)
- [ ] T061 [P] Gennemgå logs fra et testforløb for tokens og personoplysninger (C7)
- [ ] T062 Gennemfør demoforløbet i `.specify/quickstart2.md` mod Nets testmiljø på iPhone og tablet på fremvisningsnetværket; dokumentér resultatet og tabellen for kort/Apple Pay/MobilePay i `docs/test/nets-demo.md` (C2, C10, C11, research.md R2)
- [ ] T063 Opdatér `README.md` med takeaway-demoforløb og opsætning af Nets-nøgler (C10)
- [ ] T064 Tilføj promptlog `docs/prompts/2026-12-07-plan-tasks-fase2.md` og opdatér spec/plan/tasks, hvis noget er ændret undervejs (C12)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (fase 1)** → **Foundational (fase 2)** → user stories.
- **US1** er forudsætning for **US2** (der skal være betalte bestillinger at vise) og **US3**.
- **US4** kan laves parallelt med US2/US3 efter T025 (tabellerne).
- **US5** kræver T025 og importmodulet fra Foundational/fase 1.
- **Polish** efter de ønskede historier.

### Within Each User Story

- Tests skrives og fejler før implementering.
- Migration → service → routes → frontend.

### Parallel Opportunities

- T003, T004, T005 parallelt i Setup.
- T007, T008, T010, T011, T018, T019 parallelt i Foundational.
- Alle tests markeret [P] i en historie kan skrives samtidigt.
- Frontend-tasks (T032/T033, T043/T044) kan laves parallelt med backend, når kontrakten (T030) er
  flettet, fordi kontrakten er aftalen mellem dem (C8).
- Med 5 i gruppen: én på US1-backend, én på US1-frontend, én på US2, én på US4, én på US5.

## Parallel Example: User Story 1

```bash
# Tests samtidigt:
T021 takeaway-price.test.js
T022 takeaway-slots.test.js
T023 takeaway-payment.test.js
T024 takeaway-auth.test.js

# Når T025 og T028 er færdige, frontend samtidigt:
T032 (guest)/takeaway/index.tsx
T033 (guest)/takeaway/time.tsx
```

## Implementation Strategy

### MVP First (US1 + US2)

1. Setup + Foundational (eller genbrug fra fase 1).
2. US1 → validér mod Nets testmiljø med testkort.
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
