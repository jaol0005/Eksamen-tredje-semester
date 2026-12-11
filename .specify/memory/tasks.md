---
description: "Task list for fase 1 – frokostbetaling og fælles kerne"
---

# Tasks: Fase 1 – Frokostbetaling med digital betalingsbekræftelse

**Input**: Design documents from `.specify/memory/` (fase 1-filerne)

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md),
[research-fase1.md](../research-fase1.md), [data-model-fase1.md](../data-model-fase1.md),
[quickstart.md](../quickstart.md), [contracts/openapi-core.yaml](./contracts/openapi-core.yaml)

**Tests**: Med. Constitution princip 11 kræver automatiske tests for betalingsreglerne, og princip
2, 5 og 7 beskriver dem. Testene skrives før implementeringen i hver historie og skal fejle først.

**Sporbarhed (C1)**: Hver task nævner det FR, den løser. Tasks uden FR er infrastruktur, som et
princip kræver.

**Fælles kerne**: Tasks markeret **[Kerne]** er den fælles kerne, som fase 2 (takeaway) også
bruger. De bygges kun her; tasks2.md skal henvise til dem (se plan.md, "Fælles kerne og fase 2").

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Kan laves parallelt (andre filer, ingen afhængighed af ufærdige tasks)
- **[Story]**: US1–US5 fra spec.md
- **[Kerne]**: Del af den fælles kerne med fase 2

## Path Conventions

Webapplikation: `backend/src/`, `backend/tests/`, `backend/migrations/`, `frontend/app/`,
`load/k6/`, `tableau/` (se plan.md).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Projektets skelet. Alle tasks er **[Kerne]**.

- [X] T001 [Kerne] Opret mappestrukturen fra plan.md (`backend/`, `frontend/`, `load/k6/`, `tableau/`, `data/kassedata/`) og `.gitignore` med `.env`, `node_modules/` og `data/kassedata/*.xlsx` (C7)
- [X] T002 [Kerne] Initialisér `backend/package.json` med Express 5, pg, node-pg-migrate, zod, swagger-ui-express, yaml, jsonwebtoken, bcrypt, pino, exceljs, nodemailer, vitest, supertest og scripts `start`, `migrate`, `seed`, `import`, `test`
- [X] T003 [P] [Kerne] Initialisér Expo-projekt med Expo Router, React Native Web, PWA-manifest og `react-native-reanimated` i `frontend/`
- [X] T004 [P] [Kerne] Opret `docker-compose.yml` med `web`, `api`, `db` og `mail` (Mailpit) med healthchecks, `k6` i profilen `load`, read-only mount af `./data/kassedata` i `api`; samt `.env.example` med `NODE_ENV`, `DATABASE_URL`, `JWT_SECRET`, `PAYMENT_GATEWAY`, `NETS_SECRET_KEY`, `NETS_CHECKOUT_KEY`, `NETS_WEBHOOK_AUTH`, `NETS_TIMEOUT_MS=10000`, `DB_STATEMENT_TIMEOUT_MS=5000`, `DB_CONNECT_TIMEOUT_MS=3000`, `DAILY_THEME_SECRET`, `PUBLIC_WEB_URL`, `SMTP_URL`, `TABLEAU_READER_PASSWORD` (C10)
- [X] T005 [P] [Kerne] Konfigurér ESLint og Prettier i `backend/` og `frontend/`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Den fælles kerne for frokost og takeaway.

**⚠️ CRITICAL**: Ingen user story kan begynde, før denne fase er færdig.

- [X] T006 [Kerne] Opret `backend/src/config.js` (miljøvariabler pr. miljø, validering ved opstart) og `backend/src/db/index.js` med pool, `withTransaction()`, `statement_timeout` og forbindelsestimeout (C9, C10)
- [X] T007 [P] [Kerne] Opret `backend/src/lib/time.js` (UTC ↔ `Europe/Copenhagen`, `danishDate()`) med unit test af kl. 11.30 i sep. og efter 25. okt. 2026 i `backend/tests/unit/time.test.js` (FR-025, C5)
- [X] T008 [P] [Kerne] Opret `backend/src/lib/money.js` (øre-heltal, formatering "61,90 kr.") med unit test (C9)
- [X] T009 [Kerne] Migration `backend/migrations/001_core.js`: `users`, `lessees`, `lessee_domains`, `email_verifications`, `hubs`, `outlets`, `products`, `prices` (EXCLUDE-overlap), `payments` (UNIQUE `gateway_payment_id`), `staff_outlets` jf. data-model-fase1.md (FR-024, C9)
- [X] T010 [P] [Kerne] Opret `backend/src/middleware/auth.js` (JWT, `requireRole()`, 401/403) og `backend/src/middleware/errors.js` (fælles fejlformat `{code, message}` på dansk) (FR-030, FR-031, C7, C8)
- [X] T011 [P] [Kerne] Opret `backend/src/middleware/validate.js` med zod `strict()` → 400 med danske beskeder pr. felt (FR-004, FR-030)
- [X] T012 [Kerne] Opret `backend/src/app.js` og `server.js`: routes, Swagger UI på `/api/docs` ud fra `backend/openapi.yaml`, `/api/health` (tjekker db), pino med redigering af `authorization`, `password`, `token`; migrationer ved opstart (FR-011, C7, C8, C10)
- [X] T013 [Kerne] Opret `backend/src/modules/users/`: `POST /api/auth/register` (med standard-HUB), `POST /api/auth/login`, `GET /api/me` (FR-001, FR-002)
- [X] T014 [P] [Kerne] Opret `backend/src/modules/locations/` med `GET /api/hubs` (inkl. salgssteder) og `GET /api/outlets?hubId=` (FR-002, C9)
- [X] T015 [P] [Kerne] Integrationstest `backend/tests/integration/payments-verify.test.js` mod `FakePaymentGateway`: verificering, afvist, annulleret, afventende, beløb eller reference stemmer ikke, timeout fra Nets, database der ikke svarer (rollback, ingen `confirmed`), 10 samtidige `verify()` → én `confirmed`, gentaget webhook → ingen ændring (FR-007–FR-011, SC-003, C2, C10, C11)
- [X] T016 [Kerne] Opret `backend/src/adapters/payment-gateway/PaymentGateway.js` (interface: `createPayment`, `getPayment`, `charge`, `cancel`, `refund`) og `FakePaymentGateway.js` med styrbare udfald (godkendt, afvist, annulleret, afventer, timeout, forkert beløb) (FR-012, C8, C11)
- [ ] T017 [Kerne] Opret `backend/src/adapters/payment-gateway/NetsGateway.js` mod Nets testmiljø (research-fase1.md R1) med timeout fra config og `Idempotency-Key` på charge; tjek felterne mod testkontoen og notér afvigelser i research-fase1.md (FR-005, FR-010, FR-011, C2)
- [X] T018 [Kerne] Opret `backend/src/modules/payments/payment.service.js` med `start()` og `verify()` (rækkelås, tjek af reference og beløb hos Nets, charge, `confirmed` + `onConfirmed`-hook pr. `purpose` i samme transaktion; afvist hook → annullér/refundér hos Nets og `failed`); kritiske fejl logges med tidspunkt og `paymentId` (FR-007–FR-011, C2, C9, C10)
- [X] T019 [Kerne] Opret `backend/src/modules/payments/webhook.routes.js` (`POST /api/payments/webhooks/nets`, tjek af Authorization, kalder kun `verify()`) (FR-007, C2)
- [X] T020 [Kerne] Opret `backend/src/modules/payments/expiry-job.js`: hvert 5. minut annulleres `pending` betalinger ældre end 15 min hos Nets → `failed`/`expired`; idempotent; startes fra `server.js` (FR-008, FR-011, research-fase1.md R6)
- [X] T021 [Kerne] Opret `backend/seed/index.js` med HUB1–3, de fem salgssteder, to lejere med maildomæner og testbrugere: ekstern gæst, intern gæst (bekræftet), gæst der har angivet intern uden bekræftelse, personale og admin (C10)
- [X] T022 [P] [Kerne] Opret `frontend/src/api/client.ts` (fetch med token, danske fejlbeskeder fra `message`, 401 → login) (FR-031, C8)
- [X] T023 [P] [Kerne] Opret `frontend/app/login.tsx` og `frontend/app/register.tsx` (navn, mail, adgangskode, valg af standard-HUB) og rollebaseret navigation til `(guest)`, `(staff)`, `(admin)` (FR-001, FR-002, FR-030)
- [X] T024 [Kerne] Opret `backend/src/modules/catalog/` med `GET /api/products?kind=` og `priceFor(productId, guestType, at)` ud fra `prices` (FR-004, FR-021, research-fase1.md R3)

**Checkpoint**: Login, profil med standard-HUB, HUB'er og salgssteder, prisopslag og betaling
gennem adapteren virker; user stories kan starte.

---

## Phase 3: User Story 1 – Gæsten betaler for sin frokost via Nets (Priority: P1) 🎯 MVP

**Goal**: Gæsten betaler én frokost via Nets, og backenden bekræfter først efter verificering.

**Independent Test**: Betal en frokost med testkort → status `confirmed` efter verify; afvis og
annullér → ingen bekræftelse.

### Tests for User Story 1 ⚠️

- [X] T025 [P] [US1] Kontrakttest af `GET /api/lunch/menu`, `POST /api/lunch/purchases`, `GET /api/lunch/purchases/{id}`, `POST /api/lunch/purchases/{id}/verify` mod `contracts/openapi-core.yaml` i `backend/tests/contract/lunch-guest.test.js` (C8)
- [X] T026 [P] [US1] Integrationstest `backend/tests/integration/lunch-payment.test.js`: godkendt → `confirmed`; afvist/annulleret → `failed` med årsag; afventende/timeout → `pending` uden bekræftelse; ingen bekræftelse uden verify hos (fake) Nets; nyt forsøg inden for 15 min genbruger den afventende betaling (ingen dobbelt reservation); gentagne og samtidige bekræftelser → én `lunch_purchases`-række og én `confirmed` (FR-005, FR-007–FR-011, SC-003)
- [X] T027 [P] [US1] Integrationstest `backend/tests/integration/lunch-price.test.js`: ekstern pris 6.190 øre for ny gæst; `price`, `amount` eller `guestType` i body → 400; betalingen gemmer HUB, salgssted, gæstetype, metode, beløb, `source = 'app'`, `is_test = true` (FR-004, FR-024, SC-006)
- [X] T028 [P] [US1] Integrationstest `backend/tests/integration/lunch-auth.test.js`: uden token → 401; staff/admin på gæsteendpoints → 403; en anden gæsts køb → 404 (FR-030)

### Implementation for User Story 1

- [X] T029 [US1] Migration `backend/migrations/002_lunch.js`: `lunch_purchases` (UNIQUE `payment_id`, `service_date`) (FR-009, data-model-fase1.md)
- [X] T030 [US1] Opret `backend/src/modules/lunch/lunch.service.js`: `getMenu()`, `createPurchase()` (aktivt salgssted og produkt, serverpris via `catalog.priceFor()`, genbrug af afventende betaling, `PaymentService.start()`), `getPurchase()`, `listMine()` og registrering af `onConfirmed`-hook for `lunch` (FR-004, FR-005, FR-007, FR-009, FR-016)
- [X] T031 [US1] Opret `backend/src/modules/lunch/guest.routes.js` med menu, purchases, purchases/mine, purchases/{id} og purchases/{id}/verify samt zod-skemaer (FR-005–FR-008, FR-030)
- [X] T032 [US1] Flet `contracts/openapi-core.yaml` ind i `backend/openapi.yaml`; fase 2's `/admin/products`, `/admin/prices` og webhook udvider de samme paths og må ikke definere dem igen (C8)
- [X] T033 [US1] Udvid `backend/seed/index.js` med produktet Frokost (`kind = 'lunch'`) og priserne intern 3.095 øre og ekstern 6.190 øre (Prisoversigt.xlsx, spec Assumptions, C10)
- [X] T034 [P] [US1] Opret `frontend/app/(guest)/index.tsx` (forside med "Køb frokost") og `frontend/app/(guest)/lunch/index.tsx`: standard-HUB og sidst brugte salgssted forvalgt, mulighed for at skifte salgssted, frokost med pris (trin 1) (FR-002, FR-006, FR-031)
- [X] T035 [US1] Opret `frontend/app/(guest)/lunch/pay.tsx` (betalingsmetode inkl. "(simuleret)" for wallets, "Betal" → Nets' side; trin 2–3) og `frontend/app/(guest)/lunch/return.tsx` (verify, polling hvert 2. s i op til 30 s, "Betalingen afventer bekræftelse", danske fejlbeskeder for afvist/annulleret med næste skridt) (FR-006–FR-008, FR-012, FR-031, research-fase1.md R5)
- [X] T036 [US1] Tæl trinene fra åbning af appen til betalingsskærmen og notér resultatet i `.specify/quickstart.md` (SC-001)

**Checkpoint**: US1 kan demonstreres alene mod Nets testmiljø.

---

## Phase 4: User Story 2 – Gæsten viser sin betalingsskærm ved buffeten (Priority: P1) 🎯 MVP

**Goal**: Efter bekræftet betaling åbnes en tydelig, interaktiv betalingsskærm med dato, salgssted,
"Testbetaling" og dagens visuelle udtryk.

**Independent Test**: Åbn betalingsskærmen på iPhone efter en testbetaling; skift testdato → andet
udtryk; tidligere køb og ubekræftede køb kan ikke åbnes.

### Tests for User Story 2 ⚠️

- [X] T037 [P] [US2] Unit test `backend/tests/unit/daily-theme.test.js`: samme dato → samme tema; to på hinanden følgende datoer i hele 2026 → forskellig palet; andet `DAILY_THEME_SECRET` → andet tema; dansk dato bruges omkring midnat (FR-014, C3)
- [X] T038 [P] [US2] Integrationstest `backend/tests/integration/lunch-receipt.test.js`: bekræftet i dag → 200 med `label = 'Testbetaling'`, dato, HUB, salgssted, tema; `pending`/`failed` → 409; køb fra i går → 410 og `canShowReceipt = false` i `mine`; en anden gæsts køb → 404 (FR-008, FR-013, FR-016)

### Implementation for User Story 2

- [X] T039 [Kerne] [US2] Opret `backend/src/lib/daily-theme.js` (HMAC-SHA256 af dansk dato, 12 paletter, 24 symboler, mønster-seed, ingen ens palet to dage i træk) (FR-014, research-fase1.md R4)
- [X] T040 [US2] Tilføj `GET /api/lunch/purchases/{id}/receipt` og `canShowReceipt` i `listMine()` i `backend/src/modules/lunch/` (FR-013, FR-016)
- [X] T041 [P] [Kerne] [US2] Opret `frontend/src/components/DailyThemePattern.tsx` (animeret mønster i dagens farver og symbol) og `frontend/src/components/PaymentScreen.tsx` (fuldskærm, "Testbetaling", stor dato, HUB og salgssted, ur med sekunder, ringeffekt ved berøring, læsbar på afstand) (FR-010, FR-013–FR-015, C3)
- [X] T042 [US2] Opret `frontend/app/(guest)/lunch/[purchaseId].tsx`, der åbnes automatisk fra `return.tsx` ved `confirmed` og kun viser skærmen, når `receipt` svarer 200 (FR-006, FR-008, FR-013)
- [X] T043 [US2] Opret `frontend/app/(guest)/purchases.tsx` (mine køb med status; knappen "Vis betalingsskærm" kun ved `canShowReceipt`) og et genvejskort til dagens betalte frokost på forsiden (FR-016)
- [X] T044 [US2] Gør PWA'en klar til iPhone: manifest, ikoner, `apple-mobile-web-app-capable`, låst stående format på betalingsskærmen og ingen dvale mens skærmen vises (Wake Lock, hvor browseren understøtter det) (FR-018, research-fase1.md R11)

**Checkpoint**: MVP (US1 + US2) er færdig og kan vises på iPhone.

---

## Phase 5: User Story 3 – Profil, standard-HUB og den rigtige pris (Priority: P2)

**Goal**: Gæsten kan skifte standard-HUB og angive at være intern; intern pris kræver bekræftelse.

**Independent Test**: Ny gæst angiver intern → ekstern pris; verificér lejermail i Mailpit → intern
pris; send pris/gæstetype fra klienten → ingen effekt.

### Tests for User Story 3 ⚠️

- [X] T045 [P] [US3] Integrationstest `backend/tests/integration/users-guest-type.test.js`: ny gæst er ekstern; angivet intern uden bekræftelse → ekstern; mail uden lejerdomæne → 422; gyldigt link → intern (`confirmed_by = 'email'`); udløbet eller brugt link → 410; `confirmedGuestType` i `PATCH /api/me` → 400; tokenet står ikke i databasen i klartekst (FR-003, FR-004, C7)
- [X] T046 [P] [US3] Udvid `backend/tests/integration/lunch-price.test.js`: bekræftet intern → 3.095 øre; angivet intern → 6.190 øre; skift af standard-HUB ændrer forvalg i menuen (FR-002–FR-004, SC-008)

### Implementation for User Story 3

- [X] T047 [Kerne] [US3] Tilføj `PATCH /api/me` (navn, `defaultHubId`, `declaredGuestType`) i `backend/src/modules/users/` (FR-002, FR-003)
- [X] T048 [Kerne] [US3] Opret `backend/src/adapters/mail/MailSender.js` (SMTP via nodemailer) og endpoints `POST /api/me/guest-type/email-verification` og `/confirm` med hash af token og 24 timers udløb (FR-003, research-fase1.md R10)
- [X] T049 [P] [US3] Opret `frontend/app/(guest)/profile.tsx`: skift standard-HUB, "Jeg arbejder hos en lejer" med mailfelt, status "Afventer bekræftelse"/"Intern bekræftet", og `frontend/app/verify-email.tsx` til linket (FR-002, FR-003, FR-031)

**Checkpoint**: US1–US3 virker hver for sig.

---

## Phase 6: User Story 4 – Admin vedligeholder stamdata og bekræfter gæstetyper (Priority: P3)

**Goal**: Admin ændrer HUB'er, salgssteder, produkter, priser og lejere og bekræfter gæstetyper.

**Independent Test**: Ret frokostprisen for eksterne → næste køb bruger den, tidligere betalinger er
uændrede; gæst og staff får 403.

### Tests for User Story 4 ⚠️

- [X] T050 [P] [US4] Integrationstest `backend/tests/integration/admin-masterdata.test.js`: CRUD på HUB'er, salgssteder, produkter, priser og lejere som admin; gæst og staff → 403; uden token → 401; ny pris afslutter den gamle og ændrer ikke `payments.amount_ore`; deaktiveret salgssted kan ikke vælges (409); admin bekræfter og fjerner intern gæstetype (FR-021, FR-022, FR-030)

### Implementation for User Story 4

- [X] T051 [Kerne] [US4] Tilføj admin-routes for HUB'er og salgssteder i `backend/src/modules/locations/admin.routes.js` (FR-021)
- [X] T052 [Kerne] [US4] Tilføj admin-routes for produkter og priser (`POST /api/admin/prices` afslutter gældende pris i samme transaktion) i `backend/src/modules/catalog/admin.routes.js` (FR-021)
- [X] T053 [Kerne] [US4] Tilføj `GET /api/admin/users`, `POST /api/admin/users/{id}/guest-type` og CRUD for lejere og maildomæner i `backend/src/modules/users/admin.routes.js` (FR-003, FR-022)
- [X] T054 [P] [US4] Opret `frontend/app/(admin)/` med sider for HUB'er og salgssteder, produkter og priser, lejere og gæstetyper (liste over gæster, der har angivet intern) – uden rapporter eller dashboards (FR-021–FR-023)

---

## Phase 7: User Story 5 – Ledelsen får et datagrundlag i Tableau (Priority: P3)

**Goal**: Kassedata for sep–okt 2026 importeres, appens betalinger registreres med de samme
oplysninger, og Tableau viser visning a–d.

**Independent Test**: Importér de ti eksportfiler, gennemfør testbetalinger, åbn Tableau: a–d for
alle tre HUB'er, kilder kan skelnes, september afstemmer.

### Tests for User Story 5 ⚠️

- [X] T055 [P] [US5] Integrationstest `backend/tests/integration/import.test.js` med en lille fixture-fil i `backend/tests/fixtures/`: PLU 378/381 → `lunch` med gæstetype; HUB og salgssted fra filnavn; samme fil to gange → ingen dubletter; appdata uændret; manglende værdier → "Ukendt" i view; samt en afstemningstest, der kører mod de rigtige filer, hvis de findes i `data/kassedata/`: september 25.458 frokoster og 81.367.550 øre (FR-024, FR-026, SC-007)
- [X] T056 [P] [US5] Integrationstest `backend/tests/integration/reporting-view.test.js`: `reporting.v_sales` har appens betalinger med `source = 'App'` og `is_test = true` og alle felter; `v_quarter_activity` har 12 kvarterer pr. HUB for september 11.00–13.45; `v_daily_sales` har betalte frokoster pr. HUB, salgssted og dag; `tableau_reader` kan ikke `INSERT`/`UPDATE` og kan ikke læse `public` (FR-024, FR-027–FR-029, SC-006)

### Implementation for User Story 5

- [X] T057 [Kerne] [US5] Migration `backend/migrations/003_import_reporting.js`: `import_runs`, `historical_sales`, `historical_daily_sales`, `historical_quarter_activity`, skemaet `reporting` med `v_sales`, `v_daily_sales`, `v_quarter_activity`, `v_outlets` og rollen `tableau_reader` med kun `SELECT` (FR-024–FR-029, C5, C6)
- [X] T058 [Kerne] [US5] Opret `backend/src/adapters/pos/PosImportAdapter.js` (interface) og `ExcelExportImportAdapter.js`, der læser *PLU rapport Total*, *PLU rapport Total (2)* og *Time rapport* (FR-026, C8, research-fase1.md R8)
- [X] T059 [Kerne] [US5] Opret `backend/src/modules/import/import.service.js` (én transaktion pr. fil, SHA-256-tjek, PLU-mapping) og CLI `npm run import -- <filer>` (FR-026)
- [ ] T060 [US5] Byg Tableau-dashboardet `tableau/madkastellet.twb` mod `tableau_reader` med visning a–d og noten om HUB1's tre salgssteder; gem skærmbilleder i `docs/tableau/`; beskriv i `docs/tableau/README.md`, hvordan `v_daily_sales` kan sammenholdes med en optælling af udleverede frokoster ved en pilot (FR-027–FR-029, SC-007, SC-009)

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T061 [P] Opret `load/k6/lunch.js` (30 køb/min i 5 min, p95 < 2000 ms for statusopslag) og kør den; gem rapporten i `docs/test/k6-lunch.md` (FR-020, SC-002, research-fase1.md R7)
- [X] T062 [P] Gennemgå alle danske fejlbeskeder (hvad gik galt, og hvad gør brugeren nu) og afprøv gæste- og adminsiderne på mobil, tablet og computer (FR-031, C4)
- [X] T063 [P] Gennemgå logs fra et testforløb for adgangskoder, tokens og personoplysninger, og tjek at git-historikken ikke indeholder secrets (C7)
- [ ] T064 Gennemfør demoforløbet i `.specify/quickstart.md` mod Nets testmiljø på iPhone på fremvisningsnetværket senest 14/12; dokumentér resultatet og tabellen for kort/Apple Pay/MobilePay i `docs/test/nets-demo.md` og tjek mod BPMN as-is/TO-BE, at køkkenet hverken scanner, godkender eller får en ny opgave, og at gæster uden smartphone stadig bruger kassen (FR-012, FR-017, FR-018, FR-019, FR-032, SC-004, SC-005, C3, C10, C11)
- [X] T065 Opdatér `README.md` med opstart, `.env`, Nets-nøgler, HTTPS-tunnel til iPhone, import af kassedata, Tableau-forbindelse og demoforløb (C10)
- [X] T066 Afprøv frisk kloning: tom mappe, ingen Docker-volumes, `.env` fra `.env.example`, `docker compose up --build` → alle services healthy, Swagger UI og seed (C10)
- [X] T067 Opdatér promptloggen `docs/prompts/2026-12-07-plan-tasks-fase1.md` og spec/plan/tasks, hvis noget er ændret undervejs (C12)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup** → **Foundational** → user stories.
- **US1** er forudsætning for **US2** (der skal være en bekræftet betaling at vise).
- **US3** kan laves efter Foundational parallelt med US1; prisdelen (T046) kræver T030.
- **US4** kan laves efter Foundational parallelt med US1–US3.
- **US5** kan laves efter Foundational; T056's test af appbetalinger kræver T029.
- **Fase 2 (takeaway)** kan starte, når Foundational er færdig (T001–T024), og bruger T039/T041
  til ordrebekræftelsen.
- **Polish** efter de ønskede historier.

### Within Each User Story

- Tests skrives og fejler før implementering.
- Migration → service → routes → frontend.

### Parallel Opportunities

- T003, T004, T005 parallelt i Setup.
- T007, T008, T010, T011, T014, T015, T022, T023 parallelt i Foundational.
- Alle tests markeret [P] i en historie kan skrives samtidigt.
- Frontend-tasks kan laves parallelt med backend, når kontrakten (T032) er flettet (C8).
- Med 5 i gruppen efter Foundational: én på US1-backend, én på US1/US2-frontend, én på US3 + US4,
  én på US5 (import og Tableau), én på fase 2.

## Parallel Example: User Story 1

```bash
# Tests samtidigt:
T026 lunch-payment.test.js
T027 lunch-price.test.js
T028 lunch-auth.test.js

# Når T030 og T032 er færdige, frontend samtidigt med backend-rettelser:
T034 (guest)/lunch/index.tsx
T035 (guest)/lunch/pay.tsx + return.tsx
```

## Implementation Strategy

### MVP First (US1 + US2)

1. Setup + Foundational (kernen, som fase 2 også bruger).
2. US1 → validér mod Nets testmiljø med testkort.
3. US2 → validér betalingsskærmen på iPhone.
4. **Stop og demonstrér** (`quickstart.md`, afsnit 3, punkt 1–6).

### Incremental Delivery

1. MVP (US1 + US2).
2. + US3 (gæstetype) og US4 (admin) parallelt.
3. + US5 (import og Tableau).
4. Polish: k6, demo, README, frisk kloning.

### Tidsplan frem mod 16/12

Kernen (T001–T024) bør være færdig 9/12, så fase 1's MVP og fase 2's MVP kan være klar senest
11/12. 12.–14/12 bruges på US3–US5, k6 og demoen på iPhone; 15/12 på frisk kloning og README.

---

## Phase 9: Convergence

Tilføjet af `/speckit-converge` 2026-12-08. Åbne tasks fra før (T017, T060 og T064) gælder stadig
og er ikke gentaget her.

- [ ] T068 CRITICAL: Udfyld afsnittet "Egne ændringer" i `docs/prompts/2026-12-04-specify-fase1.md`, `docs/prompts/2026-12-07-plan-tasks-fase1.md` og `docs/prompts/2026-12-08-implement.md`, og tilføj afsnittet i `docs/prompts/2026-12-04-constitution.md`, med det, gruppen selv har rettet, valgt fra eller tilføjet (skal skrives af gruppen) per Constitution 12 (partial)
- [X] T069 Skriv testrapporten `docs/test/testrapport.md` med én række pr. testpunkt i constitution princip 11 (verificering hos Nets, afventende/afviste/annullerede betalinger, manglende svar, gentagne og samtidige bekræftelser, intern/ekstern pris og forsøg på at sende pris eller gæstetype, 401/403 og øvrige fejlkoder, import og adskillelse af kilder), hvilke testfiler der dækker det, og resultatet af seneste kørsel for begge faser; henvis til k6-rapporterne per Constitution 11, SC-003 (partial)

---

## Phase 10: Feedback fra Martine (2026-12-11)

Tilføjet efter Martines feedback på PoC'en (spec, Clarifications session 2026-12-11; plan,
afsnittet "Ændringer efter feedback fra Martine"). Numrene fortsætter efter T073 i tasks2.md.
Implementeret i commit `1f10183`; de åbne tasks er dokumentation, demo og gruppens egne ændringer.

**Afhængigheder**: T074 før T075–T078 og T080. T079 før T080. Backend (T074–T081) før frontend
(T082–T085). T087 kan laves sideløbende med T088.

### Backend

- [X] T074 Migration `backend/migrations/007_guests_and_weekly_menu.js`: `lunch_purchases.guest_count` (0–5) og `guest_unit_price_ore`; fjern `users.declared_guest_type`, `confirmed_guest_type`, `guest_type_confirmed_by`, `guest_type_confirmed_at` og tabellen `email_verifications`; afslut gæsteprisen 61,90 kr. og indsæt 60,95 kr. (prishistorik bevares); opret `menu_days`; `down` genskaber de gamle views per FR-003, FR-021, FR-024, FR-034
- [X] T075 [US3] Profil kun med lejermail: `register()` i `backend/src/modules/users/users.service.js` afviser mails uden for aktive `lessee_domains` (400, felt `email`); `PATCH /api/me` tager kun `name` og `defaultHubId`; fjern `email-verification.js`, `/me/guest-type/…` og `/admin/users…`; test i `backend/tests/integration/health-auth.test.js` og `lunch-price.test.js` per FR-001, FR-003, FR-022, SC-008
- [X] T076 [US1] [US3] Gæster som tilkøb i `backend/src/modules/lunch/`: `guestCount` (0–5, zod) på `POST /api/lunch/purchases`; beløb = medarbejderpris + guestCount × gæstepris; en afventende betaling genbruges kun ved samme salgssted, frokost og antal gæster; `GET /api/lunch/menu` giver `guestPriceOre`, `maxGuests` og `todaysMenu`; test først i `backend/tests/integration/lunch-price.test.js` (beløb, højst 5, genbrug) per FR-003, FR-004, FR-005, SC-008
- [X] T077 [US2] Kvitteringen giver `guestCount` og `validAllDay`; købet giver `guestCount` og `guestUnitPriceOre` (`backend/src/modules/lunch/lunch.service.js`); test i `lunch-price.test.js` per FR-013, FR-016
- [X] T078 [US5] `reporting.v_sales` deler et frokostkøb med gæster i en medarbejderrække (`internal`, antal 1) og en gæsterække (`external`, antal = gæster); `v_daily_sales` tæller personer; test i `backend/tests/integration/reporting-view.test.js` per FR-024, FR-029, SC-006
- [X] T079 [P] [US6] `MenuSource`-interface i `backend/src/adapters/menu-source/` med `FakeMenuSource` (to faste ugeplaner) og `HttpMenuSource` (`GET ?from=&to=`, timeout, `MenuSourceError`); `MENU_SOURCE`, `MENU_API_URL` og `MENU_TIMEOUT_MS` i `backend/src/config.js` per FR-034, C8
- [X] T080 [US6] Modulet `backend/src/modules/menu/`: `menu_days` læses og hentes ved første visning, søndagsjob hver time (henter næste uge én gang om søndagen, dansk tid), `GET /api/menu/week` og `POST /api/admin/menu/refresh`; kobles på i `app.js` og `server.js`; test først i `backend/tests/integration/menu.test.js` (mandag–fredag, søndagsjob, 401/403, HTTP-format og fejl) per FR-033–FR-035, SC-010
- [X] T081 Kontrakt: ret `.specify/memory/contracts/openapi-core.yaml` (fjern gæstetype-endpoints og -felter, tilføj `guestCount`, `LunchMenuItem`, `MenuWeek`, `/menu/week`, `/admin/menu/refresh`) og flet `backend/openapi.yaml` med `tools/merge-openapi.mjs --with-takeaway`; `routes-documented.test.js` består per C8

### Frontend

- [X] T082 [P] [US1] [US3] `frontend/src/components/GuestCounter.tsx` og "Tag gæster med" i `frontend/app/(guest)/lunch/index.tsx` med dagens ret; `pay.tsx` viser opdelingen (din frokost, N × gæstepris, i alt) og sender `guestCount` per FR-003, FR-006, FR-033
- [X] T083 [P] [US2] `frontend/src/components/PaymentScreen.tsx` viser "1 + N gæster" med stor skrift og "gælder hele dagen" (ur uden nedtælling); forsiden og *Mine køb* viser gæster og "Gælder hele dagen" per FR-013, FR-016
- [X] T084 [P] [US3] [US4] Fjern gæstetype fra brugerfladen: kortet på `profile.tsx`, `verify-email.tsx`, `admin/guests.tsx` og menupunktet "Gæstetyper"; `register.tsx` beder om arbejdsmail; `admin/products.tsx` viser "Medarbejderpris" og "Gæstepris" (kun medarbejderpris for takeaway); `admin/lessees.tsx` forklarer, at domænerne styrer oprettelse per FR-001, FR-021, FR-022
- [X] T085 [P] [US6] `frontend/src/components/WeekMenu.tsx`, `frontend/app/(guest)/menu.tsx` (denne og næste uge, dagens ret fremhævet) og `frontend/app/admin/menu.tsx` (sidst hentet, "Hent denne og næste uge"); menupunktet *Ugens menu* for medarbejder og admin per FR-033, FR-034

### Seed, drift og dokumentation

- [X] T086 Seed (`backend/seed/index.js`): medarbejderne `mette@klp.test`, `ivan@klp.test`, `anna@oerestad-raadgivning.test` og gæstepris 6.095 øre; `README.md` (testbrugere, ugens menu, demoforløb), `.env.example` (`MENU_SOURCE`, `MENU_API_URL`) og `load/k6/common.js` (k6-brugere på `klp.test`) per C10
- [ ] T087 Opdatér dokumenter, der stadig beskriver gæstetyper: `.specify/data-model-fase1.md` (users uden gæstetype, `lunch_purchases.guest_count` og `guest_unit_price_ore`, `menu_days`, pristyper), `.specify/research-fase1.md`, `.specify/quickstart.md` (demotrin med gæster og ugens menu i stedet for mailbekræftelse), `docs/tableau/README.md` (opdelingen i medarbejder og gæster) og `docs/test/testrapport.md` (række 5 henviser til den slettede `users-guest-type.test.js`; tilføj rækker for gæster som tilkøb og `menu.test.js` og resultatet af seneste kørsel) per Constitution 11, 12
- [ ] T088 Visuel kontrol og skærmbilleder til rapporten efter `docker compose down -v && docker compose up --build`: køb med 2 gæster, betalingsskærm med "1 + 2 gæster", forsiden med "Gælder hele dagen", *Ugens menu* og admin "Ugens menu" på iPhone og computer per FR-018, SC-005
- [ ] T089 CRITICAL: Udfyld "Egne ændringer" i `docs/prompts/2026-12-11-feedback-martine.md` med det, gruppen selv har rettet, valgt fra eller tilføjet (skal skrives af gruppen) per Constitution 12
- [ ] T090 [US6] Afklar med Martine, om Madkastellet har et menu-API (adresse og format). Findes det, tilpasses `HttpMenuSource` og `MENU_API_URL` sættes; ellers beskrives det i rapporten som TO-BE, og testkilden bruges i demoen per FR-034, Assumptions
- [ ] T091 (udskudt, efter aflevering) Aktiveringsmail ved oprettelse af profil, så det verificeres, at mailen på lejerdomænet tilhører brugeren; kan genbruge `MailSender` og Mailpit per Clarifications 2026-12-11 (kendt begrænsning), C7
