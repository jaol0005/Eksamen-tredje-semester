---
description: "Task list for fase 1 – frokostbetaling og fælles kerne"
---

# Tasks: Fase 1 – Frokostbetaling med digital betalingsbekræftelse

**Input**: Designfilerne for fase 1 (genereret 2026-12-09 med `/speckit-tasks` efter
`/speckit-analyze`; erstatter versionen fra 2026-12-07)

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md),
[research-fase1.md](../research-fase1.md), [data-model-fase1.md](../data-model-fase1.md),
[quickstart.md](../quickstart.md), [contracts/openapi-core.yaml](./contracts/openapi-core.yaml)

**Constitution**: versionsforslag 2.0.0. Simuleringen af MobilePay og Apple Pay (T044, T056) bygger
på præciseringen af princip 2 og 7 og må først merges til main, når gruppen har vedtaget
forslaget (plan.md, Gate-resultat).

**Tests**: Med. Constitution princip 11 kræver automatiske tests af betalingsreglerne. Testene
skrives før implementeringen i hver fase og skal fejle først. Hver række i plan.md, "Teststrategi",
har mindst én test-task (se "Dækning af princip 11" nederst).

**Sporbarhed (C1)**: Hver task nævner de FR'er, SC'er eller principper, den løser. FR-numrene er
spec'ens numre fra 2026-12-09.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Kan laves parallelt (andre filer, ingen afhængighed af ufærdige tasks)
- **[Story]**: US1–US5 fra spec.md. Setup, Foundational og Polish har ingen story-label.
- Hver task har en fil-sti.

## Path Conventions

Webapplikation som i plan.md: `backend/src/`, `backend/tests/{unit,integration,contract,helpers,fixtures}/`,
`backend/migrations/`, `backend/seed/`, `backend/scripts/`, `frontend/app/`, `frontend/src/`,
`db/init/`, `load/k6/`, `tableau/`, `docs/test/`, `docs/tableau/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Projektets skelet og Docker Compose. Alt i denne fase er en del af den fælles kerne.

- [X] T001 Opret mappestrukturen fra plan.md, "Source Code" (`backend/{migrations,seed,scripts,src,tests/unit,tests/integration,tests/contract,tests/helpers,tests/fixtures}`, `frontend/`, `db/init/`, `load/k6/`, `load/results/`, `tableau/`, `docs/test/`, `docs/tableau/`, `data/kassedata/`, `exports/`) og `.gitignore` med `.env`, `node_modules/`, `data/kassedata/`, `exports/`, `load/results/`, `.expo/` og `dist/` (C7, C10)
- [X] T002 Initialisér `backend/package.json` (ESM, Node 22) med `express@5`, `pg`, `node-pg-migrate`, `zod`, `swagger-ui-express`, `yaml`, `jsonwebtoken`, `bcrypt`, `pino`, `pino-http`, `exceljs`, `nodemailer` og devDependencies `vitest`, `supertest`, `ajv`, `ajv-formats`; scripts `start`, `migrate`, `seed`, `import`, `export:tableau`, `test` (C8, C10)
- [X] T003 [P] Initialisér Expo i `frontend/` (TypeScript, Expo Router, React Native Web, `react-native-reanimated`, `openapi-typescript` som devDependency) med web-output `static` og PWA-manifest med dansk navn og ikoner i `frontend/app.json`. `openapi-typescript` 7 kræver TypeScript 5, mens Expo 58 bruger TypeScript 6, så `frontend/package.json` har en `overrides`-regel for den (FR-023, FR-025, R14)
- [X] T004 [P] Kopiér `.specify/memory/contracts/openapi-core.yaml` til `backend/openapi.yaml`, og opret `backend/scripts/check-contract.js`, der fejler, hvis en path, et skema, et felt eller en enum-værdi fra `openapi-core.yaml` mangler eller er ændret i `backend/openapi.yaml`. Nye paths, skemaer, felter og enum-værdier er tilladt, så senere faser kun kan tilføje (C8, plan2.md K6)
- [X] T005 [P] Opret `backend/Dockerfile` (node:22-alpine, `npm ci` med devDependencies, så `npm test` kan køre i containeren). Build-konteksten er repoets rod, så `openapi-core.yaml` kopieres med til kontrakttjekket (`.dockerignore` i roden). Containeren kører som brugeren `node`, der ejer `/app`, ellers kan vitest ikke skrive sine midlertidige filer (rettet 2026-12-09) og `backend/docker-entrypoint.sh` (kører en angivet kommando i stedet, fx `npm test`; `DATABASE_URL` bygges af `POSTGRES_*`, `DB_HOST` og `DB_PORT`): `node-pg-migrate up` → `node seed/index.js`, når `SEED_ON_START=true` → `node src/server.js` (C10)
- [X] T006 [P] Opret `frontend/Dockerfile` (multistage: `npx expo export -p web` → nginx) og `frontend/nginx.conf`, der serverer `dist/` med fallback til `index.html` og sender `location /api/` videre til `http://api:3000` (samme origin, ingen CORS) (C8, C10, R14)
- [X] T007 [P] Opret `db/init/01-roles.sh`: opretter rollen `tableau_reader` (LOGIN, adgangskode fra `TABLEAU_READER_PASSWORD`), `ALTER ROLE tableau_reader SET default_transaction_read_only = on`, `REVOKE ALL ON SCHEMA public FROM tableau_reader` og databasen `madkastellet_test` til de automatiske tests (FR-032, R10, R12)
- [X] T008 Opret `docker-compose.yml` med:
  - `db` (postgres:17, healthcheck `pg_isready`, navngivet volume, port 5432 til Tableau, `./db/init` mountet i `/docker-entrypoint-initdb.d`)
  - `api` (build `backend/`, `env_file: .env`, `depends_on: db: condition: service_healthy`, healthcheck `wget -qO- http://localhost:3000/api/health`, `./data/kassedata:/data/kassedata:ro`, `./exports:/app/exports`)
  - `web` (build `frontend/`, port `8080:80`, `depends_on: api: condition: service_healthy`, healthcheck `GET http://127.0.0.1/`, fordi `localhost` i Alpine peger på IPv6, og nginx lytter på IPv4)
  - `mail` (axllent/mailpit, UI på port 8025, healthcheck `/mailpit readyz`)
  - `k6` (grafana/k6, `profiles: [load]`, `./load:/load`, kommando `run --summary-export /load/results/summary.json /load/k6/lunch-status.js`)

  (C10, R11)
- [X] T009 [P] Opret `.env.example` med alle variabler fra plan.md, "Drift". Brug eksempelværdierne `NETS_API_URL=https://test.api.dibspayment.eu`, `NETS_TIMEOUT_MS=8000`, `DB_CONNECT_TIMEOUT_MS=3000`, `DB_STATEMENT_TIMEOUT_MS=5000`, `PENDING_EXPIRY_MINUTES=15`, `CARD_CHECKOUT_MODE=embedded`, `CARD_GATEWAY=nets`, `MOBILEPAY_MODE=simulated`, `SMTP_HOST=mail`, `SMTP_PORT=1025`, `PUBLIC_WEB_URL=http://localhost:8080`, `DB_HOST=db`, `DB_PORT=5432` og `SEED_ON_START=true`. Alle secrets står som `change-me` (C7, C10)
- [X] T010 [P] Konfigurér ESLint og Prettier i `backend/eslint.config.js`, `frontend/eslint.config.js` (`eslint-config-expo`) og `.prettierrc`. ESLint 9 og 10 bruger flat config, så `.eslintrc.cjs` er erstattet (ændret 2026-12-09, C12)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Den fælles kerne, som frokost (fase 1) og takeaway (fase 2) bruger: konfiguration,
database, fejlformat, login og roller, stamdata-opslag og betalingsmodulet med
`FakeNetsGateway`.

**⚠️ CRITICAL**: Ingen user story kan begynde, før denne fase er færdig.

### Konfiguration, database og HTTP-lag

- [X] T011 Opret `backend/src/config.js`: zod-skema for alle variabler i `.env.example` og `NODE_ENV=development|test|production`. I `production` nægter API'et at starte med værdien `change-me`. I `test` er `CARD_GATEWAY=fake`, og databasen er `madkastellet_test`. Den valgfrie `DB_LOCK_TIMEOUT_MS` (standard 2000) gør `lock_timeout` styrbar i testene (C7, C10)
- [X] T012 [P] Opret `backend/src/db/index.js`: pg-pool med `connectionTimeoutMillis` fra `DB_CONNECT_TIMEOUT_MS` (3000) og pr. forbindelse `statement_timeout` 5000 og `lock_timeout` 2000; `withTransaction(fn)` med BEGIN/COMMIT/ROLLBACK; SQLSTATE `57014` og `55P03` og forbindelsestimeout bliver til `DatabaseUnavailableError` (FR-014, C9, C10, R5)
- [X] T013 [P] Opret `backend/src/lib/clock.js` (`now()`, som tests kan styre) og `backend/src/lib/time.js` (`toDanishDate(ts)`, `danishDayBounds(date)`, `formatDanish(ts)` og `danishWeekday(date)` med `Europe/Copenhagen`) (FR-021, FR-030)
- [X] T014 [P] Unit test `backend/tests/unit/time.test.js`. Kl. 11.30 dansk tid skal være 09.30 UTC den 15/9-2026 og 10.30 UTC den 26/10-2026 og vises som 11.30 begge gange. 23.59.59 og 00.00.00 dansk tid giver to forskellige danske datoer (FR-030, SC-010, C11)
- [X] T015 [P] Opret `backend/src/lib/money.js` (heltal i øre, `formatKr(6190) === "61,90 kr."`, afviser ikke-heltal) og `backend/tests/unit/money.test.js` (C9)
- [X] T016 [P] Opret `backend/src/http/errors.js` og `backend/src/http/request-id.js`. `errors.js` har fejlklasser og en handler, der altid svarer i kontraktens `Error`-format `{ code, message, details?, requestId }` med danske beskeder. Koderne er enum'en i `Error.code`: `DatabaseUnavailableError` → 503 `SERVICE_UNAVAILABLE`, gateway-timeout → 504 `GATEWAY_TIMEOUT` og gatewayfejl → 502 `GATEWAY_ERROR`. `request-id.js` sætter id'et på `req` og i headeren `X-Request-Id` (FR-025, C8, C10)
- [X] T017 [P] Opret `backend/src/http/auth.js`: JWT HS256 med `JWT_SECRET`, gyldigt i 30 dage, med kun `sub`. Rolle og gæstetype læses fra databasen ved hvert kald. Et manglende eller ugyldigt token giver 401 `UNAUTHENTICATED`. `requireRole(...roles)` giver 403 `FORBIDDEN` ved forkert rolle (FR-003, C7, R13)
- [X] T018 [P] Opret `backend/src/http/validate.js`: zod `.strict()` for body, query, params og headere. Fejl giver 400 `VALIDATION_ERROR` med en dansk besked pr. felt i `details` (FR-004, FR-007, R8)

### Migrationer

- [X] T019 Opret migrationen `backend/migrations/001_core.js` præcis som i data-model-fase1.md:
  - Udvidelserne `pgcrypto`, `citext` og `btree_gist`.
  - Tabellerne `hubs`, `sales_points`, `tenants`, `tenant_email_domains`, `users`, `email_verifications`, `products` og `prices`.
  - Constraints:
    - `users.role` er `guest`/`staff`/`admin`
    - `CHECK ((confirmed_guest_type = 'internal') = (guest_type_confirmed_by IS NOT NULL))`
    - `CHECK (work_email_verified_at IS NULL OR work_email IS NOT NULL)`
    - `UNIQUE (work_email) WHERE work_email_verified_at IS NOT NULL`
    - `sales_points.pos_name text UNIQUE` og `UNIQUE (hub_id, name)`
    - `tenant_email_domains.domain citext UNIQUE`
    - `email_verifications.token_hash text NOT NULL UNIQUE`
    - `prices.amount_ore int > 0`
    - `EXCLUDE USING gist (product_id WITH =, guest_type WITH =, tstzrange(valid_from, valid_to) WITH &&)`
  - Alle FK'er er `ON DELETE RESTRICT`.

  (FR-001–FR-005a, FR-026, C9)
- [X] T020 Opret migrationen `backend/migrations/002_payments.js` præcis som i data-model-fase1.md:
  - `payments` med:
    - `status` `pending`/`confirmed`/`declined`/`cancelled`/`expired`
    - `method` `card`/`mobilepay`/`apple_pay` og `channel` `nets_test`/`simulated`
    - `CHECK (source = 'app')` og `CHECK (is_test)`
    - `UNIQUE (user_id, idempotency_key)` og `UNIQUE (channel, gateway_payment_id)`
    - `CHECK (channel = 'simulated' OR method = 'card' OR method = 'mobilepay')`
    - et partielt indeks på `(created_at) WHERE status = 'pending'` og et indeks på `(user_id, created_at DESC)`
  - `payment_confirmations` med `payment_id` som PK og FK, `verified_via` `return`/`webhook`/`status_poll`/`reconcile_job` og en trigger, der afviser en række, hvis `verified_amount_ore` ≠ `payments.amount_ore`.
  - `simulated_gateway_payments` med `payment_id` UNIQUE, `method` `mobilepay`/`apple_pay` og `status` `created`/`authorized`/`charged`/`declined`/`cancelled`.

  (FR-008, FR-013, FR-017, FR-029, C2, C9)

### App, test-hjælpere og seed

- [X] T021 Opret `backend/src/app.js` (fabrik med injicerbare adaptere: gateways, mail og ur) og `backend/src/server.js`:
  - `app.js`: Express 5, request-id, pino-http, JSON-body, routere under `/api`, Swagger UI på `/api/docs` fra `backend/openapi.yaml`, `GET /api/health` (`SELECT 1` → 200 `{status:'ok', db:'ok'}`, ellers 503) og fejlhandleren.
  - pino-http får `redact` = `req.headers.authorization`, `req.headers.cookie`, `*.password`, `*.token`, `*.phoneNumber` og `*.workEmailToken`.
  - `server.js` starter serveren og afstemningsjobbet (T031), undtagen når `NODE_ENV=test`, og lukker pænt ned ved SIGTERM.

  (FR-016, C7, C8, C10)
- [X] T022 Opret test-hjælperne og `backend/vitest.config.js` (testfilerne kører én ad gangen mod samme database):
  - `backend/tests/helpers/test-db.js` nulstiller `madkastellet_test` og kører migrationerne.
  - `backend/tests/helpers/app.js` laver appen med `FakeNetsGateway`, et styrbart ur og en mail-adapter i hukommelsen.
  - `backend/tests/helpers/users.js` opretter brugere og tokens pr. rolle og gæstetype.
  - `backend/tests/helpers/contract.js` validerer svar mod `backend/openapi.yaml` med ajv.
  - `backend/tests/helpers/log-capture.js` opsamler pino-output.

  (C11, R12)
- [X] T023 Opret `backend/seed/index.js` med idempotente upserts:
  - HUB1 (Kantinen, Kayīs og Madboderne), HUB2 og HUB3 (hver én kantine). `pos_name` skal være præcis navnet i kassefilernes filnavne i `data/kassedata/`, fx `HUB1 Kantinen`. Tjek filnavnene først.
  - Produktet Frokost (`kind = 'lunch'`) med priserne intern 3095 og ekstern 6190 øre fra `valid_from = 2026-01-01`.
  - Lejerne "Nordlys A/S" (`nordlys.test`) og "Havblik ApS" (`havblik.test`).
  - Testbrugere med adgangskoden fra `SEED_USER_PASSWORD`:
    - admin og personale
    - en ekstern gæst
    - en intern gæst, der er bekræftet via arbejdsmail (`work_email` på `nordlys.test` er verificeret)
    - en gæst, der har angivet intern uden bekræftelse
  - Alle gæster har HUB1 som standard-HUB.
  - Kassefilerne lå ikke i `data/kassedata/` ved implementeringen (2026-12-09). `pos_name` følger derfor formatet i research R9 og kontraktens eksempel: `HUB1 Kantinen`, `HUB1 Kayis`, `HUB1 Madboderne`, `HUB2 Kantinen` og `HUB3 Kantinen`. T091 tjekker navnene mod de rigtige filer og retter seed, hvis de afviger (C12).

  (C10, FR-002, FR-005)

### Brugere, steder og katalog (kerne)

- [X] T024 Opret `backend/src/modules/users/` (`user.service.js`, `auth.routes.js`, `me.routes.js`):
  - `POST /api/auth/register` (navn, mail, adgangskode på mindst 8 tegn og `defaultHubId`, som kontrakten kræver; bcrypt cost 12). Rettet 2026-12-09: tasken sagde "valgfrit", men `openapi-core.yaml` har `defaultHubId` som påkrævet, og kontrakten gælder (C8, C12). En ny bruger har altid `role = guest` og er ekstern.
  - `POST /api/auth/login` giver 401 `UNAUTHENTICATED` ved en forkert mail eller adgangskode.
  - `GET /api/me`.

  (FR-001, FR-002, FR-003, FR-005)
- [X] T025 [P] Opret `backend/src/modules/locations/` (`location.service.js`, `routes.js`): `GET /api/hubs` (aktive HUB'er med aktive salgssteder) og `GET /api/sales-points?hubId=`, plus servicefunktionen `getActiveSalesPoint(id)`, der giver 409 `INACTIVE` for et deaktiveret salgssted (FR-002, FR-026, C9)
- [X] T026 [P] Opret `backend/src/modules/catalog/` (`catalog.service.js`, `routes.js`): `GET /api/products` med prisen for brugerens bekræftede gæstetype og `priceFor(productId, guestType, at)`, der finder den pris i `prices`, som gælder på tidspunktet (FR-006, FR-007, R8)

### Betalingsmodulet (kerne)

- [X] T027 [P] Opret `backend/src/adapters/payment-gateway/PaymentGateway.js` og `FakeNetsGateway.js`:
  - `PaymentGateway.js` er interfacet i JSDoc: `createPayment({ paymentId, amountOre, method, pageUrl, returnUrl })`, `describeCheckout(gatewayPaymentId)` (data til betalingssiden, når den genindlæses, uden at oprette en ny betaling hos gatewayen; tilføjet 2026-12-09, C12), `getPayment()` med `outcome` `created`/`reserved_only`/`charged`/`declined`/`cancelled`, `charge(gatewayPaymentId, amountOre, idempotencyKey)` og `cancel()`.
  - `FakeNetsGateway.js` kan styres pr. betaling: charged, reserved_only, declined, cancelled, forkert beløb, forkert reference og en forsinkelse over `NETS_TIMEOUT_MS`. Den tæller kald til `charge` og `cancel`.

  (FR-011–FR-014, C8, C11, R3)
- [X] T028 [P] Opret `backend/src/adapters/payment-gateway/GatewayRouter.js`: `for(method)` giver `{ channel, gateway }`:
  - `card` → `nets_test`
  - `mobilepay` → `nets_test` eller `simulated` efter `MOBILEPAY_MODE`
  - `apple_pay` → altid `simulated`

  Gatewayene injiceres. `CARD_GATEWAY=fake` giver `FakeNetsGateway` for `nets_test` (FR-017, R3)
- [X] T029 Skriv integrationstesten `backend/tests/integration/payment-service.test.js` mod `FakeNetsGateway` med en test-handler for `purpose = 'lunch'`. Den skal fejle, før T030 er lavet, og dække:
  - `charged` → `confirmed` og 1 række i `payment_confirmations`
  - `reserved_only` → ét `charge`-kald med `Idempotency-Key = payments.id` og derefter `confirmed`
  - `declined` og `cancelled` → ingen bekræftelse
  - forkert beløb eller reference → `declined` med `status_reason = 'amount_mismatch'`, `cancel` kaldet og en kritisk log med `paymentId`
  - gatewayen svarer for sent → fortsat `pending`
  - rækken er låst af en anden forbindelse → `DatabaseUnavailableError` og ingen bekræftelse
  - handleren kaster en fejl i `onConfirmed` → ingen række i `payment_confirmations` og status `pending`; et senere `verify` bekræfter én gang
  - 10 samtidige `verify` → 1 række og ét `charge`
  - en afgjort betaling ændres ikke
  - `start(tx, …)` kalder ikke gatewayen; `openCheckout(paymentId)` efter commit kalder `createPayment` med `pageUrl` og `returnUrl` fra test-handlerens `checkoutInfo`, og `Checkout.purchaseId` er handlerens `recordId`

  (FR-011–FR-014, FR-016, SC-003, C2, C9, C10, C11)
- [X] T030 Opret `backend/src/modules/payments/payment.service.js` og `purpose-handlers.js`:
  - `start(tx, { userId, salesPointId, purpose, guestType, method, amountOre, idempotencyKey })` opretter betalingen i den transaktion, som kalderen giver, og giver `{ paymentId }`. Den kalder ikke gatewayen.
  - `openCheckout(paymentId)` kaldes af modulet efter commit: `checkoutInfo`, `gateway.createPayment` med `NETS_TIMEOUT_MS`, gemmer `gateway_payment_id` og giver `Checkout`. Ved timeout er betalingen stadig `pending`, og API'et svarer 504 (plan2.md K5).
  - `verify(paymentId, via)` følger research R4: `FOR UPDATE`, `getPayment`, tjek af reference og beløb, `charge`, og derefter `payment_confirmations` + `confirmed` + handleren i én transaktion.
  - `cancel(paymentId, reason)` og `expire(paymentId)`.
  - `registerPurposeHandler(purpose, { onConfirmed, checkoutInfo })`. `checkoutInfo(paymentId)` giver `{ recordId, pagePath, returnPath, description }`. `openCheckout()` bruger den til `pageUrl`, `returnUrl` og teksten til Nets, og `recordId` bliver `purchaseId` i `Checkout` (plan.md, "Moduler og grænser"; plan2.md K1–K2).
  - Alle overgange bruger `UPDATE … WHERE id = $1 AND status = 'pending'`. Kritiske fejl logges med tid, `requestId` og `paymentId`.

  (FR-011–FR-016, C2, C9, C10, R4, R5)
- [X] T031 Opret `backend/src/modules/payments/reconcile-job.js` med `runOnce()` og `start()`. Jobbet kører hvert 30. sekund og bruger `pg_try_advisory_lock`:
  - Betalinger, der har været `pending` i over 20 s, verificeres med `via = 'reconcile_job'`.
  - Betalinger, der har været `pending` i over `PENDING_EXPIRY_MINUTES`, annulleres hos gatewayen og bliver `expired`. Har gatewayen allerede trukket beløbet, bekræftes betalingen i stedet.

  (FR-014, R5)
- [X] T032 [P] Skriv integrationstesten `backend/tests/integration/reconcile-job.test.js` med falsk ur:
  - Efter 16 min bliver betalingen `expired`, og `cancel` er kaldt.
  - Er beløbet trukket hos gatewayen, bliver betalingen `confirmed` i stedet.
  - Ved to samtidige `runOnce()` er det kun ét, der arbejder.

  (FR-014, C11)
- [X] T033 Opret `backend/src/modules/payments/webhook.routes.js` med `POST /api/payments/webhooks/nets`. `Authorization` skal være lig med `NETS_WEBHOOK_AUTH`, ellers svares 401. Betalingen findes med `gateway_payment_id`, og endpointet kalder kun `verify(id, 'webhook')`, så indholdet af webhooket aldrig bruges som status (FR-011, FR-013, C2)
- [X] T034 [P] Skriv integrationstesten `backend/tests/integration/webhook.test.js`:
  - Forkert `Authorization` → 401 og intet `verify`.
  - Et webhook, der siger "charged", mens gatewayen siger declined → `declined`.
  - Samme webhook 5 gange → 1 række i `payment_confirmations`.

  (FR-011, FR-013, SC-003, C2, C11)

### Frontend (kerne)

- [X] T035 [P] Opret API-klienten og fejlvisningen:
  - `frontend/src/api/schema.d.ts` genereres med `openapi-typescript` fra `backend/openapi.yaml` (script `gen:api`).
  - `frontend/src/api/client.ts` sender tokenet med, viser `Error.message` på dansk, sender gæsten til login ved 401 og viser en dansk besked ved netværksfejl.
  - `frontend/src/components/ErrorMessage.tsx` viser fejlen.

  (FR-025, C8)
- [X] T036 [P] Opret `frontend/app/(auth)/login.tsx` og `frontend/app/(auth)/register.tsx` (navn, mail, adgangskode og valg af standard-HUB fra `GET /api/hubs`). Opret `frontend/app/_layout.tsx` med rollebaseret navigation til `(guest)` og `(admin)`. Personale ser en side uden opgaver (FR-022). Gæstens forside er `/`, admin starter på `/admin` (`(admin)/admin.tsx`) og personale på `/staff` (`(staff)/staff.tsx`), fordi to `index.tsx` i forskellige grupper giver samme adresse (FR-001, FR-002, FR-003, FR-025)

**Checkpoint**: Login, roller, HUB'er og salgssteder, prisopslag og `PaymentService` virker mod
`FakeNetsGateway`, og testene T014, T015, T029, T032 og T034 består. User stories kan starte.

---

## Phase 3: User Story 1 – Gæsten betaler for sin frokost via Nets (Priority: P1) 🎯 MVP

**Goal**: Gæsten betaler én frokost i højst 3 trin med kort i Nets' testmiljø eller med simuleret
MobilePay eller Apple Pay. Backenden bekræfter først efter verificering hos gatewayen.

**Independent Test**: Log ind som den eksterne testgæst, betal med Nets' godkendte testkort, og
se status `confirmed` først efter `verify`. Afvis og annullér, og se, at der ingen bekræftelse
er. Betal med simuleret MobilePay (swipe) og Apple Pay (to tryk), og se "Simuleret" i data
(quickstart afsnit 3, punkt 1–4 og 7–11).

### Tests for User Story 1 ⚠️

> Skriv testene først, og se dem fejle, før implementeringen.

- [X] T037 [P] [US1] Skriv kontrakttesten `backend/tests/contract/lunch.contract.test.js`. Svarene (200/201/400/401/404/409) valideres mod `backend/openapi.yaml` for `GET /api/lunch/menu`, `POST /api/lunch/purchases`, `GET /api/lunch/purchases/mine`, `GET /api/lunch/purchases/{id}`, `POST …/verify`, `GET …/checkout`, `POST …/cancel`, `GET /api/payments/mine`, `GET /api/payments/{id}` og `/api/payments/simulated/{id}` (GET, authorize og decline) (C8)
- [X] T038 [P] [US1] Skriv integrationstesten `backend/tests/integration/lunch-purchase.test.js`:
  - `GET /api/lunch/menu` uden `hubId` bruger standard-HUB'en og giver ét element pr. aktivt salgssted med Frokost til 6190 øre for en ekstern gæst.
  - Uden headeren `Idempotency-Key` → 400.
  - Samme nøgle to gange → 200 med samme køb og 1 betaling.
  - En anden afventende frokostbetaling og en ny nøgle → 409 `PAYMENT_PENDING` med `pendingPurchaseId`. En afventende takeaway-betaling (`purpose = 'takeaway'`) blokerer ikke et frokostkøb (plan2.md K4).
  - `price`, `amount`, `amountOre` eller `guestType` i body → 400 og 0 nye betalinger.
  - Et deaktiveret salgssted → 409 `INACTIVE`.
  - Betalingen gemmer salgssted, gæstetype, metode, `channel`, beløb, `source = 'app'` og `is_test = true`.
  - `apple_pay` giver altid `channel = simulated`, og `mobilepay` giver `simulated`, når `MOBILEPAY_MODE=simulated`.
  - `checkout.banners` indeholder "TESTMILJØ – ingen rigtige penge" og "Nets testmiljø" eller "Simuleret".
  - En gateway-timeout ved oprettelsen → 504, og betalingen er stadig `pending`.

  (FR-006–FR-010, FR-014, FR-015, FR-017, FR-029, SC-007, C11)
- [X] T039 [P] [US1] Skriv integrationstesten `backend/tests/integration/lunch-verify.test.js`:
  - `POST …/verify` med `charged` → `confirmed` og `isTest = true`.
  - `declined` og `cancelled` → status og en dansk `message` med næste skridt.
  - `reserved_only` uden mulighed for at trække → `pending` og "Afventer bekræftelse".
  - API'et har intet endpoint, hvor klienten kan sætte status.
  - `POST …/cancel` på en afventende betaling → `cancelled`, og gatewayens `cancel` er kaldt.
  - `cancel` på en bekræftet betaling → 409 `ALREADY_SETTLED`.
  - `GET …/checkout` på en afgjort betaling → 409.

  (FR-011, FR-012, FR-014, SC-003, C2, C11)
- [X] T040 [P] [US1] Skriv integrationstesten `backend/tests/integration/simulated-gateway.test.js`:
  - Apple Pay uden `confirmation` eller med en ukendt værdi → 400. `double_tap` og `biometric` godkender.
  - MobilePay uden `swipeConfirmed = true` eller med et nummer, der ikke har 8 cifre → 400.
  - `authorize` alene giver ikke `confirmed`. Det kræver `verify`.
  - `decline` → `declined` efter `verify`.
  - En anden gæsts simulerede betaling → 404.
  - Mobilnummeret findes hverken i nogen tabel eller i den opsamlede log.

  (FR-017, FR-017a, C2, C7, C11)
- [X] T041 [P] [US1] Skriv integrationstesten `backend/tests/integration/lunch-auth.test.js`:
  - Uden token → 401 på alle `/api/lunch/*` og `/api/payments/*` undtagen webhooket.
  - Personale og admin på gæste-endpoints → 403.
  - En anden gæsts køb → 404.
  - Admin kan læse `GET /api/payments/{id}`.

  (FR-003, C11)

### Implementation for User Story 1

- [X] T042 [US1] Opret migrationen `backend/migrations/003_lunch.js` med `lunch_purchases` (`id` uuid PK, `payment_id uuid NOT NULL UNIQUE FK → payments`, `product_id uuid NOT NULL FK → products`) (FR-009, C9)
- [X] T043 [P] [US1] Opret `backend/src/adapters/payment-gateway/NetsGateway.js` (kerne) mod `NETS_API_URL` som beskrevet i research R1:
  - `POST /v1/payments` med `order.reference = paymentId`, beløb i øre og DKK, `checkout.url`, `termsUrl`, `notifications.webHooks` med `NETS_WEBHOOK_AUTH`, og `EmbeddedCheckout` eller `HostedPaymentPage` efter `CARD_CHECKOUT_MODE`.
  - `GET /v1/payments/{id}`, hvor `summary` omsættes til `outcome`.
  - `POST …/charges` med `Idempotency-Key` og `POST …/cancels`.
  - Timeout med `AbortController` efter `NETS_TIMEOUT_MS`.
  - `checkout` får felterne `netsPaymentId`, `netsCheckoutKey`, `netsCheckoutScriptUrl` eller `hostedPaymentPageUrl`.
  - `NETS_SECRET_KEY` logges aldrig.
  - Unit-testen `backend/tests/unit/nets-gateway.test.js` tjekker request-formatet, status-mappingen, timeout og at nøglen ikke kommer med i fejl mod et falsk `fetch` (tilføjet 2026-12-09, C11). Webhooks sendes kun med, når `PUBLIC_WEB_URL` er HTTPS. `termsUrl` er `${PUBLIC_WEB_URL}/vilkaar` (siden findes ikke endnu; T058 tjekker, om Nets kræver den).

  (FR-011, FR-015, FR-017, C2, C7, R1)
- [X] T044 [P] [US1] Opret `backend/src/adapters/payment-gateway/SimulatedWalletGateway.js` (gemmer tilstand i `simulated_gateway_payments`, og `charge` er idempotent) og `backend/src/modules/payments/simulated.routes.js`:
  - `GET /api/payments/simulated/{id}` med `label` "… (simuleret) – Testbetaling" og bannerne.
  - `POST …/authorize`: MobilePay kræver `phoneNumber` `^[0-9]{8}$` og `swipeConfirmed: true`. Apple Pay kræver `confirmation` `double_tap`/`biometric`. Nummeret valideres, men gemmes og logges ikke.
  - `POST …/decline`.
  - `purchaseId` og `returnUrl` i svaret kommer fra formålets `checkoutInfo` via `PaymentService.checkoutLinks(payment)`, så siden virker for alle formål (plan2.md K2).
  - Kun ejeren har adgang (andre får 404).

  (FR-017, FR-017a, C2, C7, R15)
- [X] T045 [US1] Opret `backend/src/modules/lunch/lunch.service.js`:
  - `getMenu(user, hubId?)`: standard-HUB'en, ét element pr. aktivt salgssted, prisen fra `catalog.priceFor` og `paymentMethods` med "(simuleret)" efter `GatewayRouter`.
  - `createPurchase(user, { salesPointId, productId, method }, idempotencyKey)`: aktivt salgssted og produkt; i én transaktion `PaymentService.start(tx, …)` (opretter `payments`) og `lunch_purchases` med låst beløb og gæstetype; efter commit `PaymentService.openCheckout(paymentId)`. Gælder samme nøgle, returneres det eksisterende køb. Er en anden betaling med `purpose = 'lunch'` `pending`, svares 409 `PAYMENT_PENDING` (plan2.md K4).
  - `getPurchase`, `listMine`, `getCheckout`, `cancelPurchase` og `verifyPurchase(via: 'return' | 'status_poll')`. `Purchase` har allerede `canShowReceipt` og `serviceDate`, fordi kontrakten kræver felterne; T063 tilføjer kun receipt-endpointet.
  - To samtidige køb med forskellige nøgler giver højst én afventende betaling (`pg_advisory_xact_lock` pr. gæst i transaktionen).
  - Registrerer handleren for `purpose = 'lunch'` med `onConfirmed` og `checkoutInfo` (`pagePath = /pay/{purchaseId}`, `returnPath = /lunch/return?purchaseId={purchaseId}`, `description = 'Frokost'`).

  (FR-002, FR-006–FR-012, FR-014)
- [X] T046 [US1] Opret `backend/src/modules/lunch/guest.routes.js` og `backend/src/modules/payments/payment.routes.js`:
  - `guest.routes.js` har `GET /api/lunch/menu`, `POST /api/lunch/purchases` (headeren `Idempotency-Key` er et uuid), `GET …/mine`, `GET …/{id}`, `POST …/{id}/verify`, `GET …/{id}/checkout` og `POST …/{id}/cancel` med strikse zod-skemaer, `requireRole('guest')` og danske `statusLabel` og `message`.
  - `payment.routes.js` har `GET /api/payments/mine` og `GET /api/payments/{id}` for ejeren eller admin.

  (FR-003, FR-004, FR-007, FR-011, FR-012, FR-014, FR-029, C8)
- [X] T047 [US1] Kobl `NetsGateway` og `SimulatedWalletGateway` til `GatewayRouter` i `backend/src/server.js`, og registrér lunch-, payment-, simulated- og webhook-routerne i `backend/src/app.js` (C8)

#### Ændringer efter browsertest af betalingssiden (2026-12-09, C12)

- [X] T043a [US1] Skriv først (fejler) og ret derefter `NetsGateway` (T043) og `backend/tests/unit/nets-gateway.test.js`:
  - `checkout.merchantHandlesConsumerData: true` og ingen `checkout.consumer`, så Nets' formular kun beder om kortnummer, udløbsdato og CVC (dataminimering).
  - `paymentMethodsConfiguration` øverst i body'en med kun den valgte metode: kort → `[{ name: 'Card', enabled: true }]`, MobilePay via Nets → `[{ name: 'MobilePay', enabled: true }]`. Så er Nets' Apple Pay og ekspresknapper slået fra pr. betaling, uden at noget skal ændres i portalen.
  - Felterne er afprøvet mod Nets' testmiljø (201) og noteret i research R1.

  (FR-015, FR-017, FR-017a, C2, C7)
- [X] T040a [P] [US1] Udvid først (fejler) `backend/tests/integration/simulated-gateway.test.js` og `backend/tests/contract/lunch.contract.test.js` med telefon-linket til simuleret Apple Pay:
  - Apple Pay har `approvalUrl` (`${PUBLIC_WEB_URL}/wallet/{linkToken}`) og `salesPoint` i `SimulatedCheckout`; MobilePay har `approvalUrl = null`.
  - `GET /api/payments/simulated/link/{linkToken}` virker uden login og giver arkets data.
  - `POST …/link/{linkToken}/authorize` med `confirmation = biometric` → `authorized`; betalingen er stadig `pending`, til `verify` har kørt (C2).
  - `POST …/link/{linkToken}/decline` → `declined` efter `verify`.
  - Et ugyldigt eller ændret token → 404; et udløbet token (15 min, falsk ur) → 410 `LINK_EXPIRED`.
  - Linket kan ikke bruges som login (`Authorization: Bearer <linkToken>` → 401), og et login-token virker ikke som link.

  (FR-017, FR-017a, C2, C7, C11)
- [X] T044a [US1] Implementér telefon-linket (T044 udvides):
  - `backend/src/modules/payments/wallet-link.js`: JWT HS256 med `JWT_SECRET`, `aud = 'simulated-wallet'`, `sim = simulatedPaymentId`, 15 minutters levetid efter uret. `backend/src/http/auth.js` afviser tokens med `aud`.
  - `simulated.routes.js`: `approvalUrl` og `salesPoint` i `SimulatedCheckout` og de tre offentlige link-ruter.
  - Kontrakten: de tre paths og felterne tilføjes i `.specify/memory/contracts/openapi-core.yaml` og `backend/openapi.yaml` (kun tilføjelser; `npm run check:contract` består).

  (FR-017, FR-017a, C2, C7, C8)
- [X] T048 [P] [US1] Opret `frontend/src/config/test-cards.ts` med Nets' testkort, skrevet af fra Nets' liste over testkort med kildelink og læsedato: mindst ét kort, der godkendes, og ét, der afvises. Udløbsdatoen beregnes som en dato i fremtiden (FR-017a, R15)
- [X] T049 [P] [US1] Opret `frontend/src/components/TestEnvironmentBanner.tsx` (fast øverst: "TESTMILJØ – ingen rigtige penge" + "Nets testmiljø" eller "Simuleret" fra `banners`) og `frontend/src/components/StatusBanner.tsx` ("Afventer bekræftelse", "Afvist", "Annulleret" eller "Udløbet" med næste skridt) (FR-012, FR-015, FR-017a, C7)
- [X] T050 [P] [US1] Opret `frontend/src/components/TestCardsPanel.tsx`. Panelet "Testkort fra Nets" har øverst et valg mellem "Visa – godkendes", "Mastercard – godkendes" og "Afvis betaling" (Nets' testkort 4925 0000 0000 0087, så afvisningen kommer fra Nets). Valget viser en kort vejledning i rækkefølge (1. kortnummer, 2. udløb, 3. CVC) med én "Kopiér"-knap pr. felt, der bruger `navigator.clipboard.writeText` og viser "Kopieret". Uden udklipsholder vises værdien markeret, så den kan kopieres manuelt. Appen udfylder aldrig Nets' felter og simulerer ikke kortbetalingen (C2). Ændret 2026-12-09 efter browsertest (FR-017a, R15)
- [X] T051 [P] [US1] Opret `frontend/src/components/NetsEmbeddedCheckout.tsx`. Komponenten indlæser `netsCheckoutScriptUrl`, starter Nets' formular med `netsPaymentId` og `netsCheckoutKey` i en container og går til retur-siden ved hændelsen `payment-completed`. Den bekræfter ikke selv noget (FR-011, FR-017a, C2, R1)
- [X] T052 [P] [US1] Opret `frontend/src/components/SwipeToConfirm.tsx` og `frontend/src/components/WalletSheet.tsx` (uden Apples eller MobilePays logoer):
  - `SwipeToConfirm.tsx` er skyderen "Swipe for at betale" og kalder først `onConfirm`, når den er trukket helt ud.
  - `WalletSheet.tsx` er et iOS-lignende ark, der glider op med beløb, salgssted og "Apple Pay (simuleret)" og knappen "Betal med Face ID". Et tryk viser en simuleret Face ID-animation og giver derefter `biometric`. "Annullér" afviser. Ændret 2026-12-09 efter browsertest: WebAuthn og to tryk er fjernet.
  - `frontend/src/components/QrCode.tsx` viser `approvalUrl` som QR-kode (pakken `qrcode`).

  (FR-017a, R15)
- [X] T053 [US1] Opret `frontend/app/(guest)/index.tsx` (trin 1). Forsiden viser ét kort pr. salgssted i standard-HUB'en, fx "Frokost – Kantinen · 61,90 kr.", fra `GET /api/lunch/menu`. Ét tryk går til trin 2. Mangler standard-HUB, sendes gæsten til profilen (FR-002, FR-010)
- [X] T054 [US1] Opret `frontend/app/(guest)/lunch/[salesPointId].tsx` (trin 2):
  - Siden viser pris og metoder (med "(simuleret)").
  - "Betal" laver et `Idempotency-Key` (uuid), som genbruges ved et nyt forsøg efter en netværksfejl, og kalder `POST /api/lunch/purchases`.
  - Ved 409 `PAYMENT_PENDING` tilbydes "Fortsæt betalingen" og "Annullér".
  - Efter svaret går appen videre efter `checkout.type` til `pay/[purchaseId]`, `simulated/[id]` eller Nets' hostede side.

  (FR-007, FR-009, FR-010, FR-014)
- [X] T055 [US1] Opret `frontend/app/(guest)/pay/[purchaseId].tsx` (trin 3, kort):
  - Siden henter `GET /api/lunch/purchases/{id}/checkout`, også når den genindlæses.
  - `TestEnvironmentBanner` øverst. `TestCardsPanel` står ved siden af `NetsEmbeddedCheckout` på brede skærme og lige over den på mobil, så man ikke skal scrolle (ændret 2026-12-09 efter browsertest).
  - Ved `nets_hosted` vises panelet først, og derefter knappen "Gå til Nets' betalingsside".

  (FR-017a, US1 scenarie 10)
- [X] T056 [US1] Opret `frontend/app/(guest)/simulated/[id].tsx` (trin 3, simuleret):
  - **MobilePay**: mobilnummer eller "Brug testnummer", "Send", derefter "Anmodning sendt til 12 34 56 78 – godkend betalingen" og `SwipeToConfirm`.
  - **Apple Pay**: et link og på computeren en QR-kode (`approvalUrl`), som åbnes på telefonen, plus "Åbn på denne enhed". Siden poller `GET /api/payments/simulated/{id}` og går til retur-siden, når den simulerede gateway har fået svar (ændret 2026-12-09).
  - Begge har en lille "Afvis"-knap og `TestEnvironmentBanner` og går til retur-siden, som beder backenden verificere.
- [X] T056a [US1] Opret `frontend/app/wallet/[token].tsx` (telefonen, uden login): `TestEnvironmentBanner` med "Simuleret" og `WalletSheet` fra `GET /api/payments/simulated/link/{token}`. "Betal med Face ID" → animation → `…/authorize`; "Annullér" → `…/decline`. Bagefter: "Godkendt i den simulerede wallet – betalingen bekræftes i appen". Udløbet link → dansk besked (FR-017a, US1 scenarie 8)

  (FR-017, FR-017a, US1 scenarie 7, 8, 9 og 11)
- [X] T057 [US1] Opret `frontend/app/(guest)/lunch/return.tsx`:
  - Siden kalder `POST …/verify` én gang og poller derefter `GET /api/lunch/purchases/{id}` hvert 2. sekund i op til 30 sekunder, mens "Betalingen afventer bekræftelse" vises.
  - Ved `confirmed` går appen videre til betalingsskærmen (før US2: en midlertidig "Betalt – Testbetaling"-visning).
  - Ved `declined`, `cancelled` og `expired` vises `message` med "Prøv igen" og "Vælg en anden metode".
  - Efter 30 s vises "Tjek igen" og "Annullér betalingen".

  (FR-011, FR-012, FR-014, US1 scenarie 2, 3 og 5)
- [ ] T058 [US1] Afprøv `NetsGateway` mod Nets' testmiljø med testnøglerne, og notér resultatet i `.specify/research-fase1.md` (R1 og R2):
  - feltnavnene, om `termsUrl` er påkrævet, og om `checkout.url` skal være HTTPS eller matche præcist
  - om `checkout.js` virker i Safari på iPhone
  - om testaftalen har MobilePay (spørg Nets' support)

  Sæt `CARD_CHECKOUT_MODE` og `MOBILEPAY_MODE` efter resultatet (FR-017, C11, R1)

  Status 2026-12-09: API-delen og browsertesten på computeren er gennemført og noteret i R1 (`CARD_CHECKOUT_MODE=embedded`, `MOBILEPAY_MODE=simulated`). Mangler: Safari på iPhone (gennem HTTPS-tunnelen, sammen med T099) og svar fra Nets' support om MobilePay. Tasken markeres, når de er gjort.
- [X] T059 [US1] Tæl trinene fra åbning af appen til betalingsbekræftelsen for alle tre metoder efter definitionen i FR-010 (én skærm = ét trin), og notér resultatet i `docs/test/trintaelling.md` (FR-010, SC-001)

**Checkpoint**: US1 kan demonstreres alene. Kort i Nets' testmiljø og simuleret MobilePay og
Apple Pay giver `confirmed` efter verificering, og T037–T041 består.

---

## Phase 4: User Story 2 – Gæsten viser sin betalingsskærm ved buffeten (Priority: P1) 🎯 MVP

**Goal**: Efter en bekræftet betaling åbnes en tydelig, interaktiv betalingsskærm med
"Testbetaling", ugedag og dato, salgssted, dagens farve og symbol, et mønster i bevægelse og et ur.
Den kan åbnes igen samme dag til kl. 23.59.59.

**Independent Test**: Efter en godkendt testbetaling åbnes skærmen på iPhone. Dato, salgssted,
"Testbetaling" og dagens udtryk tjekkes, og en berøring giver en ringeffekt. Med et falsk ur dagen
efter giver receipt 410 (quickstart afsnit 3, punkt 5 og 6).

### Tests for User Story 2 ⚠️

- [X] T060 [P] [US2] Skriv unit-testen `backend/tests/unit/daily-theme.test.js`:
  - Samme dato giver samme udtryk.
  - 60 datoer i træk fra 2026-09-01 og alle datoer i 2026–2028: to datoer i træk har aldrig samme farve.
  - `colorIndex` er 0–6, og `symbol` er et af de 12 i kontrakten.
  - En anden `DAILY_THEME_SECRET` giver en anden række.
  - Kl. 23.59.59 og 00.00.00 dansk tid giver hver sin dato.

  (FR-019, SC-006, C3, C11)
- [X] T061 [P] [US2] Skriv integrationstesten `backend/tests/integration/lunch-receipt.test.js` med falsk ur:
  - En bekræftet betaling fra i dag → 200 med `label = 'Testbetaling'`, `serviceDate`, `weekday`, HUB, salgssted og `theme`, og `channelLabel = 'Simuleret'` ved en simuleret kanal. Svaret valideres mod `Receipt`.
  - `pending`, `declined` og `cancelled` → 409 `NOT_CONFIRMED` uden `theme`.
  - Bekræftet kl. 10.00 og hentet kl. 23.59.59 dansk tid → 200. Hentet kl. 00.00.00 næste dag → 410 `RECEIPT_EXPIRED`.
  - `canShowReceipt` i `mine` følger samme regel.
  - En anden gæsts køb → 404.
  - `DailyTheme` findes kun i `Receipt`-svaret, ikke i andre svar (US2 scenarie 4).

  (FR-018, FR-019, FR-021, C3, C11)

### Implementation for User Story 2

- [X] T062 [US2] Opret `backend/src/lib/daily-theme.js` (kerne) som beskrevet i research R6:
  - Blokke på 7 dage fra 2026-01-05.
  - `HMAC-SHA256(DAILY_THEME_SECRET, 'colors:' + blokstart)` giver en permutation af 7 farver. Har den forrige blok samme sidste farve som denne bloks første, byttes første og anden.
  - Symbolet er `HMAC-SHA256(…, 'symbol:' + dato) mod 12`.
  - Paletten er 7 farver med kontrast på mindst 4.5:1 mod hvid tekst.

  (FR-019, C3, R6)
- [X] T063 [US2] Tilføj `GET /api/lunch/purchases/{id}/receipt` i `backend/src/modules/lunch/guest.routes.js` og `getReceipt()` i `lunch.service.js`. Betingelsen er `status = 'confirmed'`, og den danske dato for `payment_confirmations.confirmed_at` skal være i dag. Ellers svares 409 eller 410. Tilføj også `canShowReceipt` og `serviceDate` i `listMine()` og `getPurchase()` (FR-018, FR-021, C3)
- [X] T064 [P] [US2] Opret `frontend/src/components/DailyThemeBackground.tsx` (et mønster i dagens farve, der bevæger sig langsomt, med `react-native-reanimated`) og `frontend/src/components/symbols/` med de 12 symboler (`star`, `leaf`, `wave`, `heart`, `sun`, `moon`, `drop`, `flower`, `bolt`, `crown`, `anchor` og `bell`) som SVG. Symbolerne skal kunne skelnes uden farvesyn. SVG'en vises som data-URI i `<Image>` (browseren tegner den), så der ikke skal bruges en ekstra native-pakke; PWA'en kører kun i browseren (tilføjet 2026-12-10, C12) (FR-019, FR-020, C3)
- [X] T065 [US2] Opret `frontend/src/components/PaymentScreen.tsx` som en fuldskærm:
  - Øverst "Testbetaling" (og "Simuleret" ved simuleret kanal).
  - Ugedag og dato med stor tekst, salgssted og HUB og dagens symbol stort.
  - `DailyThemeBackground`, et ur med sekunder og en synlig ringeffekt ved berøring.
  - Teksten skal kunne læses på en armslængdes afstand.

  (FR-018, FR-019, FR-020, US2 scenarie 1 og 2)
- [X] T066 [US2] Opret `frontend/app/(guest)/receipt/[id].tsx`:
  - Skærmen henter receipt og viser `PaymentScreen`, men kun ved 200.
  - Den henter igen, når appen kommer i forgrunden og ved midnat dansk tid. Ved 410 lukker den og viser "Betalingen gælder ikke længere".
  - Wake Lock holder skærmen tændt, hvor browseren understøtter det.
  - Ret `return.tsx`, så den åbner skærmen automatisk ved `confirmed`.

  (FR-018, FR-021, Edge Cases "Skærmen er åben ved midnat")
- [X] T067 [US2] Opret `frontend/app/(guest)/purchases.tsx` ("Mine køb" med status, beløb og "Testbetaling"; knappen "Vis betalingsskærm" kun ved `canShowReceipt`) og et genvejskort til dagens betalte frokost på `frontend/app/(guest)/index.tsx` (FR-021, US2 scenarie 5 og 6)
- [X] T068 [US2] Gør PWA'en klar til iPhone i `frontend/app/+html.tsx` og `frontend/public/` med `apple-mobile-web-app-capable`, `apple-touch-icon`, `theme-color`, en manifest-fil, stående format og ingen zoom på betalingsskærmen. Zoom slås kun fra, mens betalingsskærmen er åben (`src/lib/web-screen.ts`), så resten af appen kan zoomes; ikonerne er lavet ud fra `assets/icon.png` (tilføjet 2026-12-10, C12) (FR-023, R14)

**Checkpoint**: MVP'en (US1 + US2) er færdig og kan vises på iPhone, og T060–T061 består.

---

## Phase 5: User Story 3 – Profil, standard-HUB og den rigtige pris (Priority: P2)

**Goal**: Gæsten kan skifte standard-HUB og angive at være intern. Den interne pris kræver en
verificeret arbejdsmail fra en lejer eller admins bekræftelse.

**Independent Test**: Den angivet interne testgæst ser 61,90 kr. Efter verificering af en
arbejdsmail på `nordlys.test` via Mailpit ser gæsten 30,95 kr. En pris eller gæstetype i et køb
giver 400 (quickstart afsnit 4).

### Tests for User Story 3 ⚠️

- [X] T069 [P] [US3] Skriv integrationstesten `backend/tests/integration/users-profile.test.js`:
  - En ny bruger er ekstern med `role = guest`.
  - `PATCH /api/me` ændrer navn, `defaultHubId` og `declaredGuestType`.
  - `confirmedGuestType` eller `role` i `PATCH` → 400.
  - En ny standard-HUB ændrer salgsstederne i `GET /api/lunch/menu`.

  (FR-002, FR-005, FR-007, US3 scenarie 1 og 8, C11)
- [X] T070 [P] [US3] Skriv integrationstesten `backend/tests/integration/work-email.test.js` med mail-adapteren i hukommelsen og falsk ur:
  - `PUT /api/me/work-email` sender én mail med et link, og databasen har kun SHA-256-hashen.
  - Linket på et lejerdomæne → intern med `guest_type_confirmed_by = 'work_email'`.
  - Et domæne uden lejer → fortsat ekstern.
  - Et brugt link eller et link efter 24 timer → 410 `LINK_EXPIRED`.
  - Samme arbejdsmail verificeret på en anden konto → 409 `WORK_EMAIL_TAKEN`, og kontoen forbliver ekstern.
  - En ny arbejdsmail og `DELETE` fjerner den automatiske bekræftelse, men ikke admins.
  - Tokenet står ikke i loggen.

  (FR-005, FR-005a, US3 scenarie 3–6, C7, C11)
- [X] T071 [P] [US3] Skriv integrationstesten `backend/tests/integration/lunch-price.test.js`:
  - Ekstern → 6190 øre. Intern bekræftet via arbejdsmail → 3095. Intern bekræftet af admin → 3095. Angivet intern uden bekræftelse → 6190.
  - En prisændring efter oprettelsen ændrer ikke `payments.amount_ore`.
  - Bliver gæstetypen bekræftet, mens en betaling afventer, beholder betalingen sin gæstetype og sit beløb.

  (FR-005–FR-008, SC-004, C5, C11)

### Implementation for User Story 3

- [X] T072 [P] [US3] Opret `backend/src/adapters/mail/MailSender.js` (interfacet `send({ to, subject, text })`), `SmtpMailSender.js` (nodemailer mod `SMTP_HOST`/`SMTP_PORT`, afsender `MAIL_FROM`) og `InMemoryMailSender.js` (kun til tests) (FR-005a, C8, R7)
- [X] T073 [US3] Tilføj `PATCH /api/me` (navn, `defaultHubId` skal være en aktiv HUB, `declaredGuestType`) i `backend/src/modules/users/me.routes.js` og `user.service.js` (FR-002, FR-005)
- [X] T074 [US3] Opret `backend/src/modules/users/work-email.service.js` og tilføj ruterne i `me.routes.js`:
  - `PUT /api/me/work-email` gemmer mailen som ikke-verificeret, fjerner en bekræftelse med `work_email` og opretter `email_verifications` (32 tilfældige bytes, SHA-256-hash og `expires_at` 24 timer frem). Linket `${PUBLIC_WEB_URL}/verify-email?token=` sendes med `MailSender`.
  - `DELETE /api/me/work-email`.
  - `POST /api/me/work-email/verify`: tjek af `used_at`, `expires_at` og at mailen er den samme; sæt `work_email_verified_at`. 409 ved overtrædelse af det unikke indeks. Hører domænet til en aktiv lejer, sættes intern med `work_email`.

  (FR-005, FR-005a, C7, R7)
- [X] T075 [P] [US3] Opret `frontend/app/(guest)/profile.tsx`. Profilen har skift af standard-HUB, "Jeg arbejder hos en lejer" med et felt til arbejdsmail, "Send link" og "Fjern". Status vises som "Ekstern", "Intern (bekræftet via arbejdsmail)", "Intern (bekræftet af admin)" eller "Angivet intern – afventer bekræftelse" (FR-002, FR-005, FR-005a, FR-025)
- [X] T076 [P] [US3] Opret `frontend/app/(guest)/verify-email.tsx`. Siden læser `token` fra adressen og kalder `POST /api/me/work-email/verify`. Den viser "Intern (bekræftet)" eller en dansk besked ved 410 ("Linket er udløbet eller brugt – send et nyt") og 409 ("Arbejdsmailen er allerede i brug") (FR-005a, US3 scenarie 5 og 6)

**Checkpoint**: US1–US3 virker hver for sig, og T069–T071 består.

---

## Phase 6: User Story 4 – Admin vedligeholder stamdata og bekræfter gæstetyper (Priority: P3)

**Goal**: Admin ændrer HUB'er, salgssteder, produkter, priser og lejere og bekræfter eller fjerner
interne gæstetyper uden rapporter i appen.

**Independent Test**: Som admin oprettes en ny ekstern pris. Næste køb bruger den, og tidligere
betalinger er uændrede. Gæst og personale får 403, og uden token gives 401 (quickstart afsnit 5).

### Tests for User Story 4 ⚠️

- [X] T077 [P] [US4] Skriv integrationstesten `backend/tests/integration/admin-masterdata.test.js`:
  - Admin kan oprette, ændre og deaktivere HUB'er, salgssteder, produkter og lejere med domæner.
  - `POST /api/admin/prices` lukker den gældende pris (`valid_to = now()`) og indsætter den nye i én transaktion. Næste køb bruger den nye pris, og tidligere `payments.amount_ore` er uændrede.
  - Overlappende perioder afvises.
  - Et deaktiveret salgssted vises ikke i menuen og giver 409 `INACTIVE` ved køb.
  - Gæst og personale → 403. Uden token → 401.

  (FR-008, FR-026, US4 scenarie 1, 3 og 4, C11)
- [X] T078 [P] [US4] Skriv integrationstesten `backend/tests/integration/admin-guest-type.test.js`:
  - `GET /api/admin/users?unconfirmedInternal=true` viser gæster, der har angivet intern uden bekræftelse.
  - `PUT /api/admin/users/{id}/guest-type` med intern → næste køb koster 3095 og `guest_type_confirmed_by = 'admin'`. Med ekstern → 6190.
  - En gæst → 403.

  (FR-005, FR-027, US4 scenarie 2, C11)

### Implementation for User Story 4

- [X] T079 [P] [US4] Opret `backend/src/modules/locations/admin.routes.js` med `GET`/`POST /api/admin/hubs`, `PATCH /api/admin/hubs/{id}`, `GET`/`POST /api/admin/sales-points` og `PATCH /api/admin/sales-points/{id}` (inkl. `pos_name` og `active`) bag `requireRole('admin')` (FR-026)
- [X] T080 [P] [US4] Opret `backend/src/modules/catalog/admin.routes.js` med `GET`/`POST /api/admin/products`, `PATCH /api/admin/products/{id}`, `GET /api/admin/prices?productId=` og `POST /api/admin/prices`, der lukker den gældende pris og opretter den nye i én transaktion (FR-008, FR-026)
- [X] T081 [P] [US4] Opret `backend/src/modules/users/admin.routes.js`:
  - `GET`/`POST /api/admin/tenants` og `PATCH /api/admin/tenants/{id}` (domæner gemmes med små bogstaver og uden `@`).
  - `GET /api/admin/users?unconfirmedInternal=`.
  - `PUT /api/admin/users/{id}/guest-type`, der sætter eller fjerner intern med `admin`.

  (FR-026, FR-027)
- [X] T082 [US4] Opret `frontend/app/(admin)/` med siderne `hubs.tsx`, `sales-points.tsx`, `products.tsx` (med priser og prishistorik), `tenants.tsx` og `guest-types.tsx` (listen over gæster, der har angivet intern) uden rapporter eller dashboards (FR-026, FR-027, FR-028, FR-025) Fase 2 tilføjede takeaway til produktsiden (type og filter).

**Checkpoint**: Admin kan vedligeholde stamdata, og T077–T078 består.

---

## Phase 7: User Story 5 – Ledelsen får et datagrundlag i Tableau (Priority: P3)

**Goal**: Kassedata for september og oktober 2026 importeres fra Excel-filerne. Appens betalinger
og de historiske data står i `reporting`-views, som Tableau kun kan læse, og dashboardet viser
visning a–d.

**Independent Test**: Importér de ti filer, gennemfør testbetalinger, og forbind som
`tableau_reader`. Septembertallene giver 25.458 og 81.367.550, der er 12 kvarterer pr. HUB, og
`INSERT` afvises (quickstart afsnit 6).

### Tests for User Story 5 ⚠️

- [X] T083 [P] [US5] Opret `backend/tests/fixtures/build-fixtures.js`, der laver små, anonymiserede `.xlsx`-filer med de tre ark (*PLU rapport Total*, *PLU rapport Total (2)* og *Time rapport*), og gem dem i `backend/tests/fixtures/`:
  - en gyldig fil (`HUB2 Kantinen 2026-09-01 - 2026-09-30.xlsx` med kendte summer for PLU 378, 381 og en ukendt PLU)
  - en fil med et manglende ark
  - en fil med et ukendt salgssted i filnavnet
  - en fil med en ugyldig værdi

  (FR-031a, C11)
- [X] T084 [P] [US5] Skriv integrationstesten `backend/tests/integration/import.test.js`:
  - Den gyldige fil giver de forventede summer i `historical_monthly_sales`, `historical_daily_sales` og `historical_quarter_activity` og en ukendt PLU som `other` i `pos_items`.
  - Samme fil igen → "Allerede importeret" og 0 nye rækker.
  - Samme salgssted og måned med et andet indhold → afvist.
  - De tre ugyldige filer → hele filen afvises med en dansk årsag og 0 rækker.
  - En checksum af `payments`, `payment_confirmations` og `lunch_purchases` før og efter er ens.
  - Findes de rigtige filer i `/data/kassedata`, afstemmes september til 25.458 frokoster og 81.367.550 øre. Ellers springes testen over med en besked.

  (FR-031, FR-031a, SC-008, C5, C11)
- [X] T085 [P] [US5] Skriv integrationstesten `backend/tests/integration/reporting.test.js`:
  - `v_sales` har én række pr. bekræftet frokostbetaling (`purpose = 'lunch'`) med `source = 'App'`, `is_test = 'Ja'`, `payment_channel` ("Nets testmiljø" eller "Simuleret"), HUB, salgssted, gæstetype, metode, beløb og `occurred_at_local`. Historiske rækker har `source = 'Historisk import'`, `is_test = 'Nej'`, `payment_method = 'Ukendt'` og `payment_channel = 'Ukendt'`.
  - `v_app_payments` har alle statusser.
  - `v_daily_sales` har frokoster pr. HUB, salgssted og dag for begge kilder.
  - `v_quarter_activity` har 12 kvarterer 11.00–13.45.
  - Som `tableau_reader`: `INSERT` og `UPDATE` giver "permission denied", og `SELECT` på `public.payments` afvises.

  (FR-029, FR-032, FR-034, SC-007, SC-009, C5, C6, C11)

### Implementation for User Story 5

- [X] T086 [US5] Opret migrationen `backend/migrations/004_import.js` med tabellerne fra data-model-fase1.md:
  - `pos_items` (`plu_code` text PK, `sales_type` `lunch`/`other`, `guest_type` NULL `internal`/`external`)
  - `import_runs` (`file_sha256` UNIQUE og `UNIQUE (sales_point_id, period_month)`, hvor `period_month` er den 1. i måneden)
  - `historical_monthly_sales` (`UNIQUE (import_run_id, plu_code)`, `CHECK (source = 'historical_import')`)
  - `historical_daily_sales` (`UNIQUE (import_run_id, sales_date, plu_code)`)
  - `historical_quarter_activity` (`quarter_start_local time`, `UNIQUE (import_run_id, quarter_start_local)`)

  Udvid `backend/seed/index.js` med PLU 378 = `lunch`/`internal` og 381 = `lunch`/`external` (FR-031, FR-031a, C5, C9)
- [X] T087 [P] [US5] Opret `backend/src/adapters/pos/PosImportAdapter.js` (interfacet `parse(fileBuffer, fileName)` → `PosImportBatch`) og `backend/src/adapters/pos/XlsxExportAdapter.js` (exceljs):
  - Adapteren læser de tre ark. Salgssted og måned læses af filnavnet `<pos_name> YYYY-MM-01 - YYYY-MM-DD.xlsx`.
  - Beløb inkl. moms omregnes til heltal i øre.
  - Kvarterer læses som dansk klokkeslæt.
  - Et manglende ark eller en ugyldig værdi giver en fejl med en dansk årsag.

  (FR-031a, C8, R9)
- [X] T088 [US5] Opret `backend/src/modules/import/import.service.js` og `backend/scripts/import.js` (`npm run import -- <fil|mappe>`):
  - Hver fil importeres i én transaktion: SHA-256-tjek, opslag af `sales_points.pos_name`, ukendte PLU'er som `other` i `pos_items` og indsættelse i de tre faktatabeller.
  - Hver fil giver én linje: "Importeret", "Allerede importeret" eller "Afvist: <årsag>".
  - Importen skriver aldrig i appens tabeller.

  (FR-031, FR-031a, C5, C6)
- [X] T089 [US5] Opret migrationen `backend/migrations/005_reporting.js`:
  - Skemaet `reporting` med `v_sales`, `v_app_payments`, `v_daily_sales`, `v_quarter_activity` og `v_sales_points` som i data-model-fase1.md. Appdelen af `v_sales` og `v_daily_sales` filtrerer på `purpose = 'lunch'`, så senere formål ikke tælles som frokost (plan2.md K3). Kolonnenavnene er engelske, og værdierne er danske visningsnavne. Manglende værdier vises som "Ukendt".
  - `GRANT USAGE ON SCHEMA reporting` og `GRANT SELECT ON ALL TABLES IN SCHEMA reporting TO tableau_reader`, oprettet kun hvis rollen findes, så testdatabasen også virker.

  (FR-029, FR-032, FR-033, FR-034, C5, C6, R10)
- [X] T090 [P] [US5] Opret `backend/scripts/export-tableau.js` (`npm run export:tableau`), der skriver hvert view i `reporting` som UTF-8-CSV til `/app/exports/` (mountet som `./exports/`) (FR-032, R10)
- [ ] T091 [US5] Importér kassesystemets ti filer fra `data/kassedata/`, afstem september (25.458 frokoster og 81.367.550 øre), og notér resultatet og eventuelle afvigelser pr. salgssted i `docs/test/import-afstemning.md` (SC-008, C6)

  Status 2026-12-10: Kassefilerne ligger ikke i `data/kassedata/`. Importen og afstemningstesten er klar (`backend/tests/integration/import.test.js` springer afstemningen over, indtil filerne findes). Kolonnerne findes ud fra overskrifterne; tjek arkenes overskrifter mod R9, når filerne er lagt i mappen.
- [ ] T092 [US5] Byg `tableau/madkastellet.twb` mod `tableau_reader`:
  - Visning a–d for HUB1–3, filtre på `source`, `is_test` og `payment_channel`, og en tekst om, at HUB1 omfatter Kantinen, Kayīs og Madboderne.
  - Gem skærmbilleder i `docs/tableau/`.
  - Beskriv i `docs/tableau/README.md`, hvordan Tableau forbinder (og CSV-reserven), og hvordan `v_daily_sales` kan sammenholdes med en optælling af udleverede frokoster ved en pilot.

  (FR-033, FR-034, SC-009, SC-011, C6)

  Status 2026-12-10: `docs/tableau/README.md` (forbindelse, CSV-reserve, views, HUB1-note og pilot) er skrevet. `tableau/madkastellet.twb` og skærmbillederne mangler og laves i Tableau Desktop efter T091.

**Checkpoint**: Alle fem user stories virker hver for sig.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Tests og dokumentation, der går på tværs af historierne, belastningstest, demo og
aflevering.

- [ ] T093 [P] Skriv integrationstesten `backend/tests/integration/logging-redaction.test.js`. Testen kører registrering, login, køb med simuleret MobilePay og arbejdsmail med `log-capture`. Den opsamlede log må ikke indeholde adgangskoden, JWT'en, mobilnummeret, verificeringstokenet eller `NETS_SECRET_KEY`. Hver fejl-linje har `requestId` og ved betalinger `paymentId` (FR-016, C7, C10, C11)
- [ ] T094 [P] Skriv kontrakttesten `backend/tests/contract/auth-matrix.test.js`:
  - Den gennemløber alle operationer i `backend/openapi.yaml`. Alle med `security` giver 401 uden token, alle `/admin/*` giver 403 for gæst og personale, og alle fejlsvar valideres mod `Error`.
  - `npm run check:contract` (T004) kører som en del af `npm test`.

  (FR-003, FR-004, C8, C11)
- [ ] T095 [P] Opret `load/k6/lunch-status.js` som beskrevet i research R11:
  - `constant-arrival-rate`, 30 køb pr. minut i 5 minutter efter 1 minuts opvarmning.
  - Hver iteration: login (et token pr. virtuel bruger), menu, køb med `Idempotency-Key`, verify, 3 × `GET /api/lunch/purchases/{id}` med tagget `name:status` og receipt.
  - Tærsklerne `http_req_duration{name:status}: ['p(95)<2000']` og `http_req_failed: ['rate<0.01']`.
  - Udvid `backend/seed/index.js` med k6-brugere, når `SEED_LOAD_USERS=true`.

  (FR-024, SC-002, C4)
- [ ] T096 Kør k6 med `CARD_GATEWAY=fake` (`docker compose --profile load run --rm k6`), og skriv `docs/test/k6-lunch.md` med p95, fejlrate, antal køb pr. minut, hardware og `load/results/summary.json` (FR-024, SC-002, C11)
- [ ] T097 [P] Gennemgå alle danske tekster og fejlbeskeder (hvad gik galt, og hvad gør brugeren nu), og afprøv gæste- og adminsiderne på mobil, tablet og computer. Notér resultatet med skærmbilleder i `docs/test/ui-gennemgang.md` (FR-025, C4)
- [ ] T098 [P] Tjek, at `.env` ikke er i git, og at git-historikken ikke indeholder secrets (`git log -p | grep -iE "secret|password|NETS_"` mod pladsholderne), og notér resultatet i `docs/test/sikkerhed.md` (C7)
- [ ] T099 Gennemfør demoforløbet i `.specify/quickstart.md`, afsnit 3, på iPhone gennem HTTPS-tunnelen og fremvisningsnetværket senest 14/12, og dokumentér det med skærmbilleder i `docs/test/nets-demo.md`:
  - godkendt testkort, afvist testkort og annullering i Nets' testmiljø
  - simuleret MobilePay og Apple Pay med Face ID og to tryk
  - tabellen for kort, Apple Pay og MobilePay, herunder om MobilePay kørte i Nets' testmiljø eller blev simuleret
  - Face ID-prompten gennem tunnelen
  - tjek mod BPMN TO-BE: køkkenet hverken scanner, godkender eller får en ny opgave, og gæster uden smartphone bruger stadig kassen

  (FR-015, FR-017, FR-022, FR-023, SC-005, SC-006, C3, C11)
- [ ] T100 Opdatér `README.md` med:
  - opstart (`docker compose up --build`) og `.env` ud fra `.env.example`
  - Nets' testnøgler, `CARD_CHECKOUT_MODE` og `MOBILEPAY_MODE`
  - testbrugerne fra seed
  - iPhone-demo med HTTPS-tunnel og `PUBLIC_WEB_URL`
  - Mailpit
  - import af kassedata, Tableau-forbindelse og CSV-reserve
  - k6, tests (`docker compose run --rm api npm test`) og demoforløbet

  (C10)
- [ ] T101 Afprøv en frisk kloning i en tom mappe uden Docker-volumes og med `.env` fra `.env.example` (+ testnøgler). `docker compose up --build` skal give `db`, `api`, `web` og `mail` healthy, Swagger UI skal virke, og seed skal være indlæst. `docker compose run --rm api npm test` skal bestå. Notér resultatet i `docs/test/frisk-kloning.md` (C10, C11)
- [ ] T102 Saml testrapporten i `docs/test/README.md` med links til trintælling (T059), importafstemning (T091), k6 (T096), UI-gennemgang (T097), sikkerhed (T098), Nets-demo (T099), frisk kloning (T101) og testresultatet fra `npm test` (C11)
- [ ] T103 Opdatér promptloggen `docs/prompts/2026-12-08-speckit-workflow-fase1-2.md` med `/speckit-implement` og egne ændringer. Hvis noget er ændret undervejs, opdateres spec.md, plan.md, tasks.md og `openapi-core.yaml` samlet (C12)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (T001–T010)**: Ingen afhængigheder. T008 kræver T005–T007.
- **Foundational (T011–T036)**: Kræver Setup og blokerer alle user stories. Inden for fasen:
  T011 → T012 → T019 → T020. T021 og T022 kræver T016–T018. T029 skrives før T030, og T030
  kræver T020, T027 og T028. T031–T034 kræver T030.
- **US1 (T037–T059)**: Kræver Foundational.
- **US2 (T060–T068)**: Kræver US1's backend (T042–T047), fordi skærmen kræver en bekræftet
  betaling. T060 og T062 (dagens udtryk) kan laves parallelt med US1.
- **US3 (T069–T076)**: Kræver Foundational. T071 kræver T045–T046 (køb).
- **US4 (T077–T082)**: Kræver Foundational. T077's test af næste køb kræver T045–T046.
- **US5 (T083–T092)**: Kræver Foundational. T085's test af appbetalinger kræver T042–T046.
  T091 kræver de rigtige kassefiler i `data/kassedata/`.
- **Polish (T093–T103)**: Kræver de ønskede historier. T099 kræver US1, US2 og T058. T101 og
  T102 sidst, og T103 helt til sidst.

### User Story Dependencies

```text
Setup → Foundational ─┬─ US1 ── US2           (MVP)
                      ├─ US3 (pristest efter US1's køb)
                      ├─ US4 (købstest efter US1's køb)
                      └─ US5 (appdata-test efter US1's køb)
                                   └──────────── Polish
```

### Within Each User Story

- Testene skrives og fejler før implementeringen.
- Migration → adapter og service → routes → frontend.
- Story færdig og checkpoint tjekket, før den næste prioritet.

### Parallel Opportunities

- **Setup**: T003–T007, T009 og T010.
- **Foundational**: T012–T018, derefter T025–T028 og T035–T036. Testene T032 og T034, når T030
  er færdig.
- **US1**: Testene T037–T041. T043 og T044 (gateways). Frontendkomponenterne T048–T052 kan laves,
  mens backend-tasks T045–T047 laves.
- **US2**: T060, T061 og T064.
- **US3**: T069–T072, T075 og T076.
- **US4**: T077–T081.
- **US5**: T083–T085 og T087 og T090.
- **Polish**: T093–T095, T097 og T098.
- **Med 5 i gruppen efter Foundational**: US1-backend, US1/US2-frontend, US3 + US4, US5 (import
  og Tableau) og fase 2 (takeaway, tasks2.md).

---

## Parallel Example: User Story 1

```bash
# Alle tests for US1 samtidigt:
Task: "T037 Kontrakttest lunch.contract.test.js"
Task: "T038 Integrationstest lunch-purchase.test.js"
Task: "T039 Integrationstest lunch-verify.test.js"
Task: "T040 Integrationstest simulated-gateway.test.js"
Task: "T041 Integrationstest lunch-auth.test.js"

# Gateways og frontendkomponenter samtidigt:
Task: "T043 NetsGateway.js"
Task: "T044 SimulatedWalletGateway.js + simulated.routes.js"
Task: "T048 test-cards.ts"
Task: "T050 TestCardsPanel.tsx"
Task: "T052 SwipeToConfirm.tsx + WalletSheet.tsx"
```

## Parallel Example: User Story 5

```bash
Task: "T083 build-fixtures.js"
Task: "T085 reporting.test.js"
Task: "T087 PosImportAdapter.js + XlsxExportAdapter.js"
Task: "T090 export-tableau.js"
```

---

## Implementation Strategy

### MVP First (US1 + US2)

1. Setup + Foundational (den fælles kerne, som fase 2 også bruger).
2. US1 → validér mod Nets' testmiljø med testkort og med de simulerede metoder.
3. US2 → validér betalingsskærmen på iPhone.
4. **Stop og demonstrér** (quickstart afsnit 3, punkt 1–6).

### Incremental Delivery

1. MVP (US1 + US2).
2. + US3 (gæstetype og arbejdsmail) og US4 (admin) parallelt.
3. + US5 (import og Tableau).
4. Polish: tests på tværs, k6, demo på iPhone, README, frisk kloning, testrapport og promptlog.

### Tidsplan frem mod 16/12

| Dato | Mål |
|---|---|
| 9.–10/12 | Setup og Foundational (T001–T036). Gruppen vedtager constitution 2.0.0 via en pull request |
| 11/12 | MVP: US1 og US2 (T037–T068) |
| 12.–13/12 | US3, US4 og US5 (T069–T092) |
| 14/12 | k6, demo på iPhone på fremvisningsnetværket (T093–T099) |
| 15/12 | README, frisk kloning, testrapport og promptlog (T100–T103) |

---

## Fælles kerne (til fase 2)

Fase 2 (takeaway) genbruger disse tasks og må ikke lave dem igen: T001–T036 (hele Setup og
Foundational), T043 (`NetsGateway`), T044 (`SimulatedWalletGateway`), T062 (`daily-theme`),
T064–T065 (`DailyThemeBackground` og `PaymentScreen`), T049–T052 (testmiljø- og
betalingskomponenter), T072 (`MailSender`), T079–T081 (admin for stamdata), T086–T089 (import og
`reporting`). Fase 2 tilføjer `purpose = 'takeaway'` og `products.kind = 'takeaway'` med en ny
migration og registrerer sin egen handler (plan.md, "Udvidelse med fase 2 og fase 3").

## Dækning af princip 11 (plan.md, "Teststrategi")

| Række i Teststrategi | Tasks |
|---|---|
| Betaling vises først som betalt efter verificering | T029, T039, T061 |
| Afventende, afviste og annullerede betalinger | T029, T032, T039 |
| Gatewayen svarer ikke | T029, T038 |
| Databasen svarer ikke | T029 |
| Fejl under bekræftelsen ruller alt tilbage | T029 |
| Gentagne og samtidige bekræftelser | T029, T034, T038 |
| Intern og ekstern pris; pris eller gæstetype fra klienten | T038, T069, T071, T078 |
| Arbejdsmail | T070 |
| 401, 403 og øvrige fejlkoder | T041, T077, T094 |
| Import og adskillelse | T084, T085 |
| Tableau kan kun læse | T085 |
| Dagens udtryk og betalingsdag | T060, T061 |
| UTC og vintertid | T014 |
| Simulerede metoder | T038, T040, T085 |
| Logs uden secrets | T040, T070, T093 |
| Belastningstest (SC-002) | T095, T096 |
| Demoforløb mod Nets' testmiljø | T058, T099 |

## Notes

- [P] betyder andre filer og ingen afhængighed af ufærdige tasks.
- Commit efter hver task eller logisk gruppe. Testene skal bestå før merge til main (C11).
- Simuleringen (T044, T052, T056) merges først, når constitution 2.0.0 er vedtaget.
- Stop ved hvert checkpoint, og tjek historien for sig.
