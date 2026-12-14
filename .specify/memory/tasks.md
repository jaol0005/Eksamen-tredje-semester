---
description: "Task list for fase 1 – frokostbetaling og fælles kerne"
---

# Tasks: Fase 1 – Frokostbetaling med digital betalingsbekræftelse

**Input**: Design documents from `.specify/memory/` (fase 1-filerne)

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md),
[research-fase1.md](../research-fase1.md), [data-model-fase1.md](../data-model-fase1.md),
[quickstart.md](../quickstart.md), [contracts/openapi-core.yaml](./contracts/openapi-core.yaml)

**Tests**: Implementerings- og testopgaver er alle nulstillet, fordi gruppens tidligere kode og
testresultater ikke dokumenterer denne selvstændige implementering. Automatiske tests kræves af
Constitution princip 11 og skrives for denne kodebase.

**Sporbarhed (C1)**: Hver task nævner det FR, den løser. Tasks uden FR er infrastruktur, som et
princip kræver.

**Fælles kerne**: Tasks markeret **[Kerne]** er den fælles kerne, som fase 2 (takeaway) også
bruger. De bygges kun her; tasks2.md skal henvise til dem (se plan.md, "Fælles kerne og fase 2").

## Format: `- [ ] Tnnn [P?] [USn] Beskrivelse med filsti`

- **[P]**: Kan laves parallelt (andre filer, ingen afhængighed af ufærdige tasks)
- **[Story]**: US1–US5 fra spec.md
- **[Kerne]**: Del af den fælles kerne med fase 2

## Path Conventions

Webapplikation: `backend/src/`, `backend/tests/`, `backend/migrations/`, `frontend/app/`,
`load/k6/`, `tableau/` (se plan.md).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Projektets skelet. Alle tasks er **[Kerne]**.

- [ ] T001 Opret selvstændig layered mappestruktur efter `.specify/memory/plan.md` med backend routes/services/repositories/adapters, frontend, `load/k6/`, `tableau/`, `data/kassedata/`; opret `.gitignore` for `.env`, `node_modules/` og `data/kassedata/*.xlsx`; genbrug ikke gruppens appkode (C7–C9)
- [ ] T002 Initialisér `backend/package.json` med Node.js 22, Express 5, `pg`, `node-pg-migrate`, `zod`, `swagger-ui-express`, `yaml`, `jsonwebtoken`, `bcrypt`, `pino`, `exceljs`, `nodemailer`, Vitest, Supertest og nødvendige scripts i `backend/package.json`
- [ ] T003 [P] Initialisér Expo SDK-projekt med Expo Router, React Native Web, TypeScript, PWA og Reanimated i `frontend/package.json` og `frontend/app.json`; behold én fælles web/iOS/Android-kodebase (FR-033, C12)
- [ ] T004 [P] Opret `docker-compose.yml` med PWA `web`, `api`, `db` med persistent volume, `mail` healthchecks og `k6`-profil; opret `.env.example` med `PAYMENT_GATEWAY=nets_test|fake`, backend-only `NETS_API_SECRET`/`NETS_WEBHOOK_AUTH` og database-, JWT-, SMTP-, tema- og URL-konfiguration (C7, C10)
- [ ] T005 [P] Konfigurér ESLint og Prettier i `backend/` og `frontend/`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Den fælles kerne for frokost og takeaway.

**⚠️ CRITICAL**: Ingen user story kan begynde, før denne fase er færdig.

- [x] T006 Opret `backend/src/config.js` med validering af miljøvariabler og gatewayvalg samt `backend/src/db/index.js` med pool, `withTransaction()`, `statement_timeout` og forbindelsestimeout (C9, C10)
- [x] T007 [P] Opret `backend/src/lib/time.js` (UTC ↔ `Europe/Copenhagen`, `danishDate()`) med unit test af kl. 11.30 i sep. og efter 25. okt. 2026 i `backend/tests/unit/time.test.js` (FR-025, C5)
- [x] T008 [P] Opret `backend/src/lib/money.js` (øre-heltal, formatering "61,90 kr.") med unit test (C9)
- [x] T009 Opret `backend/migrations/001_core.js` med brugere, gæstetype, `auth_sessions`, steder, produkter/priser og `payments`; status er `pending|confirmed|failed`, `failure_reason` er `declined|cancelled|expired|amount_mismatch`, `gateway` er `nets_test|fake`, og gatewayreference er unik (FR-024, FR-030, C7, C9)
- [ ] T010 [P] Opret `backend/src/middleware/auth.js` med JWT + aktiv/revokeret `auth_sessions`-kontrol og `requireRole()` (401/403), samt `backend/src/middleware/errors.js` med dansk `{code,message}`-fejlformat (FR-030, FR-034, C7, C8)
- [x] T011 [P] Opret `backend/src/middleware/validate.js` med zod `strict()` → 400 med danske beskeder pr. felt (FR-004, FR-030)
- [ ] T012 Opret `backend/src/app.js`/`server.js` og API/service/data-access-lag med central fejlhåndtering, healthcheck, Swagger UI fra `backend/openapi.yaml`, migrations-on-start og Pino redaction for `authorization`, `cookie`, `password`, `token` og secrets (FR-011, C7–C10)
- [x] T013 Opret `backend/src/modules/users/` med register/login, `/api/auth/csrf`, logout og `/api/me`; web auth sætter HttpOnly cookie uden JWT i JSON og kræver sessionbundet CSRF-token + valideret Origin ved mutationer; native auth returnerer bearer-token (FR-001, FR-002, FR-034, C7)
- [ ] T014 [P] Opret `backend/src/modules/locations/` med `GET /api/hubs` (inkl. salgssteder) og `GET /api/outlets?hubId=` (FR-002, C9)
- [ ] T015 [P] Opret `backend/tests/integration/payments-verify.test.js` mod Fake: alle statusser, amount/reference mismatch, timeout, rollback, samtidige verify og dubleret webhook; kræv `confirmed` kun efter verificeret charge (FR-007–FR-011, SC-003, C2, C11)
- [x] T016 Opret `backend/src/adapters/payment-gateway/PaymentGateway.js` og Fake-adapter med styrbare success/declined/cancelled/pending/timeout/mismatch; returnér altid gatewayklassifikation `fake` (FR-012, C8, C11)
- [ ] T017 Opret `backend/src/adapters/payment-gateway/NetsGateway.js` mod officielle test API, Embedded Checkout på localhost og `Idempotency-Key` på charge; håndtér create-timeout uden ukritisk retry og notér verificerede kontoafvigelser i `.specify/research-fase1.md` (FR-005, FR-010, FR-011, C2)
- [x] T018 Opret `backend/src/modules/payments/payment.service.js`: transaktionel/idempotent verify, verificér reference, beløb og `chargedAmount` før `confirmed`; usikker status forbliver `pending`; sæt `failure_reason` kun på verificeret udfald (FR-007–FR-011, C2, C9, C10)
- [ ] T019 Opret `backend/src/modules/payments/webhook.routes.js` med HTTPS-only deployment, konstant-tidskontrol af Authorization, hurtig 200-ACK, deduplikering og fælles `verify()`-flow; webhookpayload er aldrig sandhedskilde (FR-007, C2)
- [ ] T020 Opret `backend/src/modules/payments/expiry-job.js`; sæt kun `failed/expired`, når Nets har bekræftet annullering/udløb, ellers behold `pending`; gør job idempotent i `backend/src/server.js` (FR-008, FR-011, research-fase1 R6)
- [ ] T021 Opret `backend/seed/index.js` med HUB1–3, de fem salgssteder, to lejere med maildomæner og testbrugere: ekstern gæst, intern gæst (bekræftet), gæst der har angivet intern uden bekræftelse, personale og admin (C10)
- [ ] T022 [P] Opret fælles `frontend/src/api/client.ts` med platformkonfigureret base URL, cookie credentials og CSRF-header kun på webmutationer, samt bearer header på native; undgå `window`/`localStorage` i fælleskode (FR-031, FR-033–FR-038, C7, C8, C12)
- [ ] T023 [P] Opret login/registreringsskærme og rollebaseret Expo Router-navigation i `frontend/app/`; anvend websession eller native token-adapter frem for direkte storage-API'er i fælles komponenter (FR-001, FR-002, FR-030, FR-034)
- [ ] T024 Opret `backend/src/modules/catalog/` med `GET /api/products?kind=` og `priceFor(productId, guestType, at)` ud fra `prices` (FR-004, FR-021, research-fase1.md R3)

**Checkpoint**: Login, profil med standard-HUB, HUB'er og salgssteder, prisopslag og betaling
gennem adapteren virker; user stories kan starte.

---

## Phase 3: User Story 1 – Gæsten betaler for sin frokost via Nets (Priority: P1) 🎯 MVP

**Goal**: Gæsten betaler én frokost via Nets, og backenden bekræfter først efter verificering.

**Independent Test**: Med Fake gennemfør success/declined/cancelled/pending og kontrollér status.
Nets-testkort og end-to-end verificering afventer ekstern testkontoopgave T082–T084.

### Tests for User Story 1 ⚠️

- [ ] T025 [P] [US1] Kontrakttest af `GET /api/lunch/menu`, `POST /api/lunch/purchases`, `GET /api/lunch/purchases/{id}`, `POST /api/lunch/purchases/{id}/verify` og auth-schemes mod `contracts/openapi-core.yaml` i `backend/tests/contract/lunch-guest.test.js`; cookie-CSRF kræves ved mutation, ikke ved GET eller native bearer (C7, C8)
- [ ] T026 [P] [US1] Integrationstest `backend/tests/integration/lunch-payment.test.js`: godkendt → `confirmed`; afvist/annulleret → `failed` med årsag; afventende/timeout → `pending` uden bekræftelse; ingen bekræftelse uden verify hos (fake) Nets; nyt forsøg inden for 15 min genbruger den afventende betaling (ingen dobbelt reservation); gentagne og samtidige bekræftelser → én `lunch_purchases`-række og én `confirmed` (FR-005, FR-007–FR-011, SC-003)
- [ ] T027 [P] [US1] Integrationstest `backend/tests/integration/lunch-price.test.js`: ekstern pris 6.190 øre for ny gæst; `price`, `amount` eller `guestType` i body → 400; betalingen gemmer HUB, salgssted, gæstetype, metode, beløb, `source = 'app'`, `is_test = true` (FR-004, FR-024, SC-006)
- [ ] T028 [P] [US1] Integrationstest `backend/tests/integration/lunch-auth.test.js`: uden token → 401; staff/admin på gæsteendpoints → 403; en anden gæsts køb → 404 (FR-030)

### Implementation for User Story 1

- [ ] T029 [US1] Migration `backend/migrations/002_lunch.js`: `lunch_purchases` (UNIQUE `payment_id`, `service_date`) (FR-009, data-model-fase1.md)
- [ ] T030 [US1] Opret `backend/src/modules/lunch/lunch.service.js`: `getMenu()`, `createPurchase()` (aktivt salgssted og produkt, serverpris via `catalog.priceFor()`, genbrug af afventende betaling, `PaymentService.start()`), `getPurchase()`, `listMine()` og registrering af `onConfirmed`-hook for `lunch` (FR-004, FR-005, FR-007, FR-009, FR-016)
- [x] T031 [US1] Opret `backend/src/modules/lunch/guest.routes.js` med menu, purchases, purchases/mine, purchases/{id} og purchases/{id}/verify samt zod-skemaer (FR-005–FR-008, FR-030)
- [x] T032 [US1] Flet `contracts/openapi-core.yaml` ind i `backend/openapi.yaml`; fase 2's `/admin/products`, `/admin/prices` og webhook udvider de samme paths og må ikke definere dem igen (C8)
- [ ] T033 [US1] Udvid `backend/seed/index.js` med produktet Frokost (`kind = 'lunch'`) og priserne intern 3.095 øre og ekstern 6.190 øre (Prisoversigt.xlsx, spec Assumptions, C10)
- [ ] T034 [P] [US1] Opret `frontend/app/(guest)/index.tsx` (forside med "Køb frokost") og `frontend/app/(guest)/lunch/index.tsx`: standard-HUB og sidst brugte salgssted forvalgt, mulighed for at skifte salgssted, frokost med pris (trin 1) (FR-002, FR-006, FR-031)
- [ ] T035 [US1] Opret `frontend/app/(guest)/lunch/pay.tsx` med tydeligt valg `nets_test`/Fake og indlejret Nets testcheckout samt `frontend/app/(guest)/lunch/return.tsx` med sikkert verify/resume og API-polling med backoff; vis korrekt dansk status og ingen bekræftelse ved retur alene (FR-006–FR-012, FR-031, research-fase1 R5)
- [ ] T036 [US1] Tæl trinene fra åbning af appen til betalingsskærmen og notér resultatet i `.specify/quickstart.md` (SC-001)

**Checkpoint**: US1 kan demonstreres mod Fake; Nets-demonstration kræver gennemført T082–T084.

---

## Phase 4: User Story 2 – Gæsten viser sin betalingsskærm ved buffeten (Priority: P1) 🎯 MVP

**Goal**: Efter bekræftet betaling åbnes en tydelig, interaktiv betalingsskærm med dato, salgssted,
"Testbetaling" og dagens visuelle udtryk.

**Independent Test**: Åbn betalingsskærmen på iPhone efter en testbetaling; skift testdato → andet
udtryk; tidligere køb og ubekræftede køb kan ikke åbnes.

### Tests for User Story 2 ⚠️

- [ ] T037 [P] [US2] Unit test `backend/tests/unit/daily-theme.test.js`: samme dato → samme tema; to på hinanden følgende datoer i hele 2026 → forskellig palet; andet `DAILY_THEME_SECRET` → andet tema; dansk dato bruges omkring midnat (FR-014, C3)
- [ ] T038 [P] [US2] Integrationstest `backend/tests/integration/lunch-receipt.test.js`: bekræftet billet inden for 10 minutter → 200 med gatewaymærkning, dato, HUB, salgssted og tema; `pending`/`failed` → 409; udløbet billet → 410 og `canShowReceipt = false` i `mine`; en anden gæsts køb → 404 (FR-008, FR-013, FR-016)

### Implementation for User Story 2

- [x] T039 [US2] Opret `backend/src/lib/daily-theme.js` (HMAC-SHA256 af dansk dato, 12 paletter, 24 symboler, mønster-seed, ingen ens palet to dage i træk) (FR-014, research-fase1.md R4)
- [x] T040 [US2] Tilføj `GET /api/lunch/purchases/{id}/receipt` og `canShowReceipt` i `listMine()` i `backend/src/modules/lunch/`; verificeret med Fake-flow for bekræftet køb, pending/failed-afvisning samt udløbet køb (FR-013, FR-016)
- [ ] T041 [P] [US2] Videreudvikl de eksisterende `DailyThemePattern.tsx` og `PaymentScreen.tsx`: roterende temaringe, pulserende symbol, farvebjælke, berøringsanimation og reduced motion; vis beløb, HUB, salgssted, 10 minutters nedtælling og korrekt Fake/Nets-testmærkning. Test på fysiske enheder afventer (FR-010, FR-013–FR-015, C3, C12)
- [ ] T042 [US2] Opret `frontend/app/(guest)/lunch/[purchaseId].tsx`, der åbnes automatisk fra `return.tsx` ved `confirmed` og kun viser skærmen, når `receipt` svarer 200 (FR-006, FR-008, FR-013)
- [ ] T043 [US2] Opret `frontend/app/(guest)/purchases.tsx` (mine køb med status; knappen "Vis betalingsskærm" kun ved `canShowReceipt`) og et genvejskort til dagens betalte frokost på forsiden (FR-016)
- [ ] T044 [US2] Gør PWA'en klar til iPhone: manifest, ikoner, `apple-mobile-web-app-capable`, låst stående format på betalingsskærmen og ingen dvale mens skærmen vises (Wake Lock, hvor browseren understøtter det) (FR-018, research-fase1.md R11)
- [ ] T090 [US2] Verificér receipt på web/PWA, iOS og Android: bekræftet betaling viser beløb og dagens servertema; pending/failed og udløbet køb giver ingen receipt; serverfejl giver genforsøg uden ugyldig bekræftelse; berøring starter animation; reduced motion stopper bevægelse; responsivt layout passer til mobil/tablet/desktop (FR-013–FR-018, C2, C3, C12)

**Checkpoint**: MVP (US1 + US2) kan demonstreres som PWA/iPhone-web; Nets-kortresultat markeres
først gennemført efter T064/T082–T084.

---

## Phase 5: User Story 3 – Profil, standard-HUB og den rigtige pris (Priority: P2)

**Goal**: Gæsten kan skifte standard-HUB og angive at være intern; intern pris kræver bekræftelse.

**Independent Test**: Ny gæst angiver intern → ekstern pris; verificér lejermail i Mailpit → intern
pris; send pris/gæstetype fra klienten → ingen effekt.

### Tests for User Story 3 ⚠️

- [x] T045 [P] [US3] Verificér gæstetypeflowet i `backend/tests/smoke/fake-lunch-flow.mjs`: ny gæst; intern uden bekræftelse; ugyldigt lejerdomæne; Mailpit; engangstoken uden login på tværs af enheder; rate limit; udløbet/genbrugt link; afvis manipulation af gæstetype/pris; token lagres hash'et (FR-003, FR-004, C7) – bestået 2026-12-09
- [ ] T046 [P] [US3] Verificér serverbestemt ekstern/intern pris (6.190/3.095 øre), genindlæsning efter bekræftelse og HUB-forvalg via `backend/tests/smoke/fake-lunch-flow.mjs` (FR-002–FR-004, SC-008) – prisændring er verificeret 2026-12-09; HUB-forvalg mangler test

### Implementation for User Story 3

- [x] T047 [US3] Profilændring for navn, `defaultHubId` og deklareret gæstetype; bekræftet type og pris kan ikke sættes af klienten (FR-002, FR-003) – verificeret i smoke-test 2026-12-09
- [x] T048 [US3] SMTP/Nodemailer-verificering med hash af engangstoken, domænetjek, 24 timers udløb, rate limit og bekræftelse uden login (FR-003, research-fase1.md R10) – verificeret i smoke-test 2026-12-09
- [ ] T049 [P] [US3] Profilens gæstetypevalg, arbejdsmail, vedvarende status, gensendelse og verify-linkskærm (FR-002, FR-003, FR-031) – webbundle er bygget; manuel UI-/enhedstest afventer

**Checkpoint**: US1–US3 virker hver for sig.

---

## Phase 6: User Story 4 – Admin vedligeholder stamdata og bekræfter gæstetyper (Priority: P3)

**Goal**: Admin ændrer HUB'er, salgssteder, produkter, priser og lejere og bekræfter gæstetyper.

**Independent Test**: Ret frokostprisen for eksterne → næste køb bruger den, tidligere betalinger er
uændrede; gæst og staff får 403.

### Tests for User Story 4 ⚠️

- [ ] T050 [P] [US4] Integrationstest `backend/tests/integration/admin-masterdata.test.js`: CRUD på HUB'er, salgssteder, produkter, priser og lejere som admin; gæst og staff → 403; uden token → 401; ny pris afslutter den gamle og ændrer ikke `payments.amount_ore`; deaktiveret salgssted kan ikke vælges (409); admin bekræfter og fjerner intern gæstetype (FR-021, FR-022, FR-030)

### Implementation for User Story 4

- [ ] T051 [US4] Tilføj admin-routes for HUB'er og salgssteder i `backend/src/modules/locations/admin.routes.js` (FR-021)
- [ ] T052 [US4] Tilføj admin-routes for produkter og priser (`POST /api/admin/prices` afslutter gældende pris i samme transaktion) i `backend/src/modules/catalog/admin.routes.js` (FR-021)
- [ ] T053 [US4] Tilføj `GET /api/admin/users`, `POST /api/admin/users/{id}/guest-type` og CRUD for lejere og maildomæner i `backend/src/modules/users/admin.routes.js` (FR-003, FR-022)
- [ ] T054 [P] [US4] Opret `frontend/app/(admin)/` med sider for HUB'er og salgssteder, produkter og priser, lejere og gæstetyper (liste over gæster, der har angivet intern) – uden rapporter eller dashboards (FR-021–FR-023)

**Checkpoint**: Admin kan ændre priser og stamdata; gæste- og personaleroller afvises.

---

## Phase 7: User Story 5 – Ledelsen får et datagrundlag i Tableau (Priority: P3)

**Goal**: Kassedata for sep–okt 2026 importeres, appens betalinger registreres med de samme
oplysninger, og Tableau viser visning a–d.

**Independent Test**: Importér de ti eksportfiler, gennemfør testbetalinger, åbn Tableau: a–d for
alle tre HUB'er, kilder kan skelnes, september afstemmer.

### Tests for User Story 5 ⚠️

- [ ] T055 [P] [US5] Integrationstest `backend/tests/integration/import.test.js` med en lille fixture-fil i `backend/tests/fixtures/`: PLU 378/381 → `lunch` med gæstetype; HUB og salgssted fra filnavn; samme fil to gange → ingen dubletter; appdata uændret; manglende værdier → "Ukendt" i view; samt en afstemningstest, der kører mod de rigtige filer, hvis de findes i `data/kassedata/`: september 25.458 frokoster og 81.367.550 øre (FR-024, FR-026, SC-007)
- [ ] T056 [P] [US5] Integrationstest `backend/tests/integration/reporting-view.test.js`: `reporting.v_sales` har appens betalinger med `source = 'App'` og `is_test = true` og alle felter; `v_quarter_activity` har 12 kvarterer pr. HUB for september 11.00–13.45; `v_daily_sales` har betalte frokoster pr. HUB, salgssted og dag; `tableau_reader` kan ikke `INSERT`/`UPDATE` og kan ikke læse `public` (FR-024, FR-027–FR-029, SC-006)

### Implementation for User Story 5

- [ ] T057 [US5] Migration `backend/migrations/003_import_reporting.js`: `import_runs`, `historical_sales`, `historical_daily_sales`, `historical_quarter_activity`, skemaet `reporting` med `v_sales`, `v_daily_sales`, `v_quarter_activity`, `v_outlets` og rollen `tableau_reader` med kun `SELECT` (FR-024–FR-029, C5, C6)
- [ ] T058 [US5] Opret `backend/src/adapters/pos/PosImportAdapter.js` (interface) og `ExcelExportImportAdapter.js`, der læser *PLU rapport Total*, *PLU rapport Total (2)* og *Time rapport* (FR-026, C8, research-fase1.md R8)
- [ ] T059 [US5] Opret `backend/src/modules/import/import.service.js` (én transaktion pr. fil, SHA-256-tjek, PLU-mapping) og CLI `npm run import -- <filer>` (FR-026)
- [ ] T060 [US5] Byg Tableau-dashboardet `tableau/madkastellet.twb` mod `tableau_reader` med visning a–d og noten om HUB1's tre salgssteder; gem skærmbilleder i `docs/tableau/`; beskriv i `docs/tableau/README.md`, hvordan `v_daily_sales` kan sammenholdes med en optælling af udleverede frokoster ved en pilot (FR-027–FR-029, SC-007, SC-009)

**Checkpoint**: Fase 1 kan demonstreres selvstændigt med import, Tableau, Docker-PWA og FakePaymentGateway; Nets-kontoafhængige beviser står særskilt.

---

## Phase 8: User Story 6 – Multiplatformklient og native-forberedelse (Priority: P1)

**Goal**: Fase 1's fælles kerne kan demonstreres som Docker-PWA og forberedes til native iOS/Android.

**Independent Test**: Web deler API og login sikkert; platformconfig er miljøspecifik; betalingsretur
åbner den relevante platform og henter status fra backend. Native build afprøves kun, hvor miljøet tillader.

- [ ] T074 [P] [US6] Konfigurér Expo Router, iOS/Android scheme og HTTPS linking-domæner i `frontend/app.json`/`frontend/app.config.ts`; fælles services må ikke importere browser/native API'er (FR-033–FR-035, C12)
- [ ] T075 [P] [US6] Opret `frontend/src/config/api.ts` med validerede web/iOS/Android API-base-URL'er pr. development/demo/production; hold secrets ude af frontendbundles (FR-037, FR-038, C7, C12)
- [ ] T076 [US6] Opret `frontend/src/auth/storage.web.ts` cookie-sessionadapter og `frontend/src/auth/storage.native.ts` SecureStore-adapter; web-JS må aldrig læse JWT og native token må aldrig skrives i AsyncStorage/logs (FR-034, SC-015, C7, C12)
- [ ] T077 [US6] Opret platformsspecifik `frontend/src/navigation/paymentReturn.*` og Expo Router return-route med app lifecycle-resume; callback indeholder kun purchase ID, og appen henter status fra backend (FR-035, SC-010, C12)
- [ ] T078 [US6] Konfigurér EAS `development`, `preview`, `production`-profiler samt konfigurerbare `ios.bundleIdentifier` og `android.package` i `frontend/eas.json` og `frontend/app.config.ts`; offentliggør ikke apps (FR-033, FR-037, SC-014)
- [ ] T079 [P] [US6] Skriv auth-integrationstests i `backend/tests/integration/auth-platform.test.js` for cookie-attributter, CSRF/Origin, logout/revokering, 401/403 samt native token-adapterkontrakten (FR-034, SC-015, C7)
- [ ] T080 [P] [US6] Skriv linking-/lifecycle-kontrakttests i `frontend/tests/payment-return.test.ts` for duplicate callback, app background/resume og pending-status uden falsk succes (FR-035, SC-010)
- [ ] T081 [US6] Dokumentér native build- og store-forudsætninger samt udestående AASA/`assetlinks.json`, signering, privacy/metadata og review i `.specify/quickstart.md`; markér native builds som miljøafhængige og offentliggørelse som ude af scope (FR-033, SC-014)
- [ ] T092 [US6] Byg iOS- og Android-development/preview builds med `eas build --profile development`/`preview` når signing/buildmiljø er tilgængeligt; afprøv login, SecureStore og betalingsretur på enheder/simulatorer, og registrér ikke-tilgængelige miljøkrav i `docs/test/native-compatibility.md` (FR-034–FR-037, SC-010, SC-015)

**Checkpoint**: PWA demonstreres gennem Docker; native-konfiguration er forberedt, og build/kompatibilitet er dokumenteret uden store-publicering.

## Phase 9: Polish & Cross-Cutting Concerns

- [x] T061 [P] Opret `load/k6/lunch.js` (30 køb/min i 5 min, p95 < 2000 ms for statusopslag) og kør den; gem rapporten i `docs/test/independent-implementation-fase1.md`, og bevar gruppens `docs/test/k6-lunch.md` som historisk reference (FR-020, SC-002, research-fase1.md R7)
  - Genkørt 2026-12-10 mod isoleret testdatabase; se `docs/test/k6-fase1-lokal.md`.
- [ ] T062 [P] Gennemgå danske fejlbeskeder i `frontend/src/` og afprøv gæste-/adminsider fra `frontend/app/` på mobil, tablet og computer; registrér resultat i `docs/test/platform-review.md` (FR-031, C4)
- [ ] T063 [P] Gennemgå logs fra `backend/src/` for adgangskoder, tokens, cookies, kortdata og personoplysninger; kontrollér secrets i git-historikken og dokumentér fund i `docs/test/security-review.md` (C7)
- [ ] T064 EKSTERN AFHÆNGIGHED (Nets-konto): Gennemfør `.specify/quickstart.md` Nets-testkortflow på iPhone med registreret HTTPS URL; dokumentér faktisk dato, gateway, status, resultat og afvigelser i `docs/test/nets-demo.md`; kontrollér BPMN-krav om køkken og eksisterende kasse (FR-012, FR-017–FR-019, FR-032, SC-004, SC-005, C3, C10, C11)
- [ ] T065 Opdatér `README.md` med opstart, `.env`, Nets-nøgler, HTTPS-tunnel til iPhone, import af kassedata, Tableau-forbindelse og demoforløb (C10)
- [ ] T066 Afprøv frisk kloning: tom mappe, ingen Docker-volumes, `.env` fra `.env.example`, `docker compose up --build` → alle services healthy, Swagger UI og seed (SC-013, C10)
- [ ] T067 Opdatér promptloggen `docs/prompts/2026-12-07-plan-tasks-fase1.md` og synkronisér spec/plan/tasks ved kravændringer (Constitution 13)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup** → **Foundational** → user stories.
- **US1** er forudsætning for **US2** (der skal være en bekræftet betaling at vise).
- **US3** kan laves efter Foundational parallelt med US1; prisdelen (T046) kræver T030.
- **US4** kan laves efter Foundational parallelt med US1–US3.
- **US5** kan laves efter Foundational; T056's test af appbetalinger kræver T029.
- **Fase 2 (takeaway)** kan starte efter Foundational og de delte auth-/betalings-/API-adapters;
  den genbruger T039/T041 til ordrebekræftelsen. Nets-kontoafhængige verificeringer kan fortsætte
  parallelt, mens Fase 2 bruger Fake.
- **Ekstern Nets-kæde**: T082 (konto credentials) → T083 (registreret HTTPS return/webhook) →
  T084 (status- og testkortscenarier) → T064 (demonstration på fremvisningsnetværk).
- **Polish** efter de ønskede historier.

### Within Each User Story

- Tests skrives og fejler før implementering.
- Migration → service → routes → frontend.

### Parallel Opportunities

- T003, T004, T005 parallelt i Setup.
- T007, T008, T010, T011, T014, T015, T022, T023 parallelt i Foundational.
- Alle tests markeret [P] i en historie kan skrives samtidigt.
- Frontend-tasks kan laves parallelt med backend, når kontrakten (T032) er flettet (C8).
- T074–T075 kan laves parallelt efter Expo-skelet; T079–T080 kan skrives parallelt efter
  OpenAPI/auth- og return-kontrakterne er fastlagt. T082–T084 kræver ekstern Nets-konto/HTTPS.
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
4. **Stop og demonstrér PWA selvstændigt** (`quickstart.md`). FakePaymentGateway gør det muligt
   at fortsætte, mens Nets-testkonto og HTTPS-retur venter på ekstern adgang.

### Incremental Delivery

1. MVP (US1 + US2).
2. + US3 (gæstetype) og US4 (admin) parallelt.
3. + US5 (import og Tableau).
4. Polish: k6, demo, README, frisk kloning.

### Tidsplan frem mod 16/12

Kernen (T001–T024) bør være færdig 9/12, så fase 1's MVP og fase 2's MVP kan være klar senest
11/12. 12.–14/12 bruges på US3–US5, k6 og demoen på iPhone; 15/12 på frisk kloning og README.

---

## Phase 10: Ekstern Nets-verificering og aflevering

Tilføjet af `/speckit-converge` 2026-12-08. Åbne tasks fra før (T017, T060 og T064) gælder stadig
og er ikke gentaget her.

- [ ] T068 EKSTERN AFHÆNGIGHED (gruppens input): Udfyld "Egne ændringer" i `docs/prompts/2026-12-04-constitution.md`, `docs/prompts/2026-12-04-specify-fase1.md`, `docs/prompts/2026-12-07-plan-tasks-fase1.md` og `docs/prompts/2026-12-08-implement.md`; gruppen skriver egne valg/ændringer (Constitution 13)
- [ ] T069 Skriv `docs/test/testrapport.md` med testpunkt, testfil, kørselsdato og faktisk resultat for begge faser; markér Nets-kontotests som ikke gennemført, indtil dokumenteret evidens foreligger (Constitution 11, SC-003)
- [ ] T082 EKSTERN AFHÆNGIGHED (Nets-konto): Indhent test API-secret og webhook authorization sikkert fra virksomhedens testkonto, konfigurér kun lokale secrets i `.env` og verificér at ingen secret havner i repo, frontendbundle eller logs; dokumentér kun secret-navne/status i `docs/test/nets-demo.md` (FR-038, SC-015, C7)
- [ ] T083 EKSTERN AFHÆNGIGHED (Nets-konto): Verificér Embedded Checkout på localhost med testnøgler; test Nets → webretur. Webhook 200-ACK og HTTPS-deployment er valgfrit og afprøves kun ved ekstern udrulning, og dokumentér konfiguration uden credentials i `docs/test/nets-demo.md` (FR-035, SC-010, C2)
- [ ] T084 EKSTERN AFHÆNGIGHED (Nets-konto): Gennemfør og registrér godkendt, afvist, annulleret og afventende testkortforløb fra `.specify/research-fase1.md`; bekræft backendens amount/reference/charge-verificering, idempotens og korrekt UI-mapping i `docs/test/nets-demo.md` (FR-005, FR-007–FR-012, SC-003, SC-011, SC-012, C2)
- [x] T093 [US6] Beskyt login, registrering og linkbekræftelse med klientbaseret rate limit; adskil lokal demo fra tunnelporten og blokér demokonti, admin og Swagger på tunnelporten. Verificeret med unit- og lokale proxytests 2026-12-10; offentlig Quick Tunnel er ikke afprøvet med ændringen (FR-034a, C7).
- [ ] T094 [US1] Verificér indlejret Nets testcheckout på localhost med faktiske testnøgler og testkort, herunder godkendt, afvist, annulleret, afventende, udløb og serververificeret beløb. Brugeren rapporterer en vellykket sandbox-betaling før seneste ændringer; øvrige statusser og flowet efter ændringerne afventer test.
- [x] T095 [US3] Automatisk domæneopslag ved registrering, fiktive aktive lejere, Mailpit-verificering og serverbestemt gæstepris; testet i isoleret Fake-database 2026-12-10.
- [x] T096 [US2] Serverfastsat billetudløb 10 minutter efter verificering, uændret ved genindlæsning og nyt login; Fake-smoketest og simuleret mobilbrowser-test af nedtælling/udløb bestået 2026-12-10. Nets-flowet skal gentestes efter ændringen.
- [ ] T097 [US6] Verificér mobilnavigation, animation, reduced motion og billet på fysiske iPhone- og Android-enheder; web er kontrolleret i emuleret mobilbrowser.

### Virksomhedsfeedback 10. december 2026

- [ ] T098 Intern gæst kan betale for interne/eksterne portioner med serverpriser, snapshots og én betaling; kræver samlet browser- og Nets-regression.
- [ ] T099 Billet udløber ved konfigureret lokal lukketid og bevarer historiske udløb; kræver regression af grænsetider og betalingsretur.
- [ ] T100 Interaktiv mobilbetalingsskærm, dagligt tema og udløbet/afvist tilstand; kræver fysisk iOS/Android og samlet browserkontrol.
- [ ] T101 Menulinks på profil og ved frokost; kræver interaktionstest på mobil og håndtering af utilgængelig side.
- [ ] T102 Opdater analytics og OpenAPI; verificér transaktioner kontra portioner og kontrakt.

### Forudbestilling – virksomhedsfeedback 10. december 2026

- [x] T103 Datoer op til syv kalenderdage frem, hverdage og konfigurerede lukkedage, valideret server-side og i mobilkalender – verificeret i isoleret API- og 390 px browsertest.
- [ ] T104 Én betaling for flere datoer, pris- og antalssnapshots og idempotent udstedelse af separate billetter.
- [ ] T105 Kommende, aktive og udløbne billetter med backendstyrede serveringstider og dagsbestemt tema.
- [ ] T106 Profil med dagens, kommende og tidligere billetter samt samlet købshistorik.
- [ ] T107 Browser-, fake-, Nets Sandbox- og regressionstest inkl. tidsgrænser; markeres først efter fuld verifikation.

- [x] T108 Dagens billet aktiveres efter verificering og kommende billetter fra lokal midnat indtil lukketid; isoleret fake-test og 40 unit-tests bestået. Nets-fejlsituationer afventer manuel regression.
