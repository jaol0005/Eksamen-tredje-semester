---
description: "Task list for fase 2 – takeaway med forudbetaling og afhentningstidspunkt"
---

# Tasks: Fase 2 – Takeaway med forudbetaling og afhentningstidspunkt

**Input**: Designfilerne for fase 2 (genereret 2026-12-09 med `/speckit-tasks` efter
`/speckit-plan`; erstatter versionen fra 2026-12-07)

**Prerequisites**: [plan2.md](./plan2.md), [spec2.md](./spec2.md),
[research.md](../research.md), [data-model.md](../data-model.md),
[quickstart2.md](../quickstart2.md), [contracts/openapi-takeaway.yaml](./contracts/openapi-takeaway.yaml).
Fase 1's [tasks.md](./tasks.md) leverer den fælles kerne.

**Forudsætning fra fase 1**: Fase 2 bygger ikke kernen igen. Følgende fase 1-tasks skal være
færdige: T001–T036 (Setup og Foundational, inkl. K1, K2 og K5 i T029–T030 og K6 i T004), T043 (`NetsGateway`), T044
(`SimulatedWalletGateway`, inkl. K2), T045 (frokostens handler med `checkoutInfo`), T049–T052
(testmiljø- og betalingskomponenter), T079–T081 (admin for stamdata) og T083–T089 (import og
`reporting`, inkl. K3). US1 og US2 kan begynde, når kernen og T043–T045 er færdige. US5 kræver
T083–T089.

**Constitution**: versionsforslag 2.0.0. Simuleret MobilePay og Apple Pay for takeaway bygger på
præciseringen af princip 2 og 7 og må først merges til main, når gruppen har vedtaget forslaget
(plan2.md, Gate-resultat).

**Tests**: Med. Constitution princip 11 kræver automatiske tests af betalingsreglerne. Testene
skrives før implementeringen i hver fase og skal fejle først. Hver række i plan2.md,
"Teststrategi (princip 11)", har mindst én test-task (se "Dækning af princip 11" nederst).

**Sporbarhed (C1)**: Hver task nævner de FR'er, SC'er eller principper, den løser. FR-numrene er
spec2's numre fra 2026-12-09.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Kan laves parallelt (andre filer, ingen afhængighed af ufærdige tasks)
- **[Story]**: US1–US5 fra spec2.md. Setup, Foundational og Polish har ingen story-label.
- Hver task har en fil-sti.

## Path Conventions

Webapplikation som i plan.md og plan2.md: `backend/src/modules/takeaway/`,
`backend/tests/{unit,integration,contract,helpers,fixtures}/`, `backend/migrations/`,
`backend/seed/`, `frontend/app/(guest|staff|admin)/takeaway/`, `frontend/src/components/takeaway/`,
`load/k6/`, `docs/test/`, `docs/tableau/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Tjek fase 1's kerne, flet kontrakten og afklar kassedataene.

- [X] T001 Tjek, at fase 1-tasks under "Forudsætning fra fase 1" er færdige, og at `npm test` består. Tjek især K1–K7: `registerPurposeHandler(purpose, { onConfirmed, checkoutInfo })`, `start(tx, …)` og `openCheckout(paymentId)`, 409 `PAYMENT_PENDING` kun inden for samme formål, at `check:contract` tillader nye enum-værdier, `Checkout.purchaseId` fra `checkoutInfo` og `purpose = 'lunch'` i appdelen af `reporting.v_sales` og `v_daily_sales`. Notér resultatet i `docs/test/fase2-forudsaetninger.md` (C8, plan2.md "Afhængigheder af fase 1")
- [X] T002 [P] Flet `.specify/memory/contracts/openapi-takeaway.yaml` ind i `backend/openapi.yaml`:
  - Tilføj de 18 paths og de nye skemaer (`TakeawayOrderStatus`, `StaffOrderStatus`, `PickupSlot`, `PickupDay`, `PickupSalesPoint`, `PickupOptions`, `TakeawayMenuItem`, `TakeawayMenu`, `TakeawayOrderCreate`, `TakeawayOrderStarted`, `TakeawayOrderLine`, `TakeawayOrder`, `StaffOrder`, `ProductionCount`, `StaffOverview`, `TakeawaySettings`, `AdminTakeawaySalesPoint`), parametrene `OrderId` og `SalesPointId` og tags.
  - Udvid enums: `ProductKind` og `Payment.purpose` med `takeaway`, og `Error.code` med `SLOT_UNAVAILABLE`, `ITEM_UNAVAILABLE`, `ALREADY_COLLECTED`, `PICKUP_DAY_OVER`, `INVALID_STATUS_CHANGE` og `NOTHING_TO_UNDO`. Tilføj `Error.pendingOrderId`.
  - De gentagne skemaer (`Error`, `Hub`, `SalesPoint`, `Checkout` osv.) må ikke findes to gange.
  - `npm run check:contract` (fase 1 T004) skal bestå, så ingen path eller skema fra `openapi-core.yaml` er fjernet eller ændret ud over enum-udvidelserne.
  - Udvid tilsvarende zod-enum'en for produkttypen i `backend/src/modules/catalog/` (fase 1 T080), så `POST`/`PATCH /api/admin/products` og `GET /api/products?kind=` accepterer `takeaway` (FR-025).

  (FR-034, C8)
- [X] T003 [P] Opret mapperne `backend/src/modules/takeaway/`, `frontend/app/(guest)/takeaway/card/`, `frontend/app/(guest)/takeaway/orders/`, `frontend/app/(staff)/takeaway/`, `frontend/app/(admin)/takeaway/` og `frontend/src/components/takeaway/` (plan2.md, "Source Code")
  Ændret 2026-12-10 (C12): personalets side ligger i `frontend/app/(staff)/staff/takeaway.tsx` (/staff/takeaway) og admins i `frontend/app/(admin)/admin/takeaway/` (/admin/takeaway), fordi `(staff)/takeaway` og `(admin)/takeaway` ville få samme adresse som gæstens /takeaway i Expo Router.
- [ ] T004 [P] Åbn én `HUB2 Kantinen`-fil for september 2026 i `data/kassedata/`, og notér i `docs/test/takeaway-kassedata.md`:
  - arknavnene, kolonnerne i *PLU rapport Take Away Specialities* og *Take Away Varegruppe rapport* og takeaway-PLU'ernes numre og varenavne
  - om takeaway-PLU'erne også står i *PLU rapport Total* (research R9)
  - antal og omsætning pr. vare og i alt, sammenlignet med faktaboksen i spec2.md (1.128 stk., 45.100 kr., 514 bestillinger). Afvigelser rettes i spec2.md's faktaboks

  (FR-031, SC-007, C5, C6)

  Status 2026-12-10: Kassefilerne ligger ikke i `data/kassedata/`. Læseren (T062) finder kolonnerne ud fra overskrifterne og genkender det afkortede arknavn (Excel tillader højst 31 tegn, så "PLU rapport Take Away Specialities" står afkortet). Tjekkes, når filerne er lagt i mappen.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Takeaways tabeller, tid, status, validering, seed og test-hjælpere, som alle
takeaway-historier bruger.

**⚠️ CRITICAL**: Ingen takeaway-historie kan begynde, før denne fase er færdig.

- [X] T005 Opret migrationen `backend/migrations/006_takeaway.js` præcis som i data-model.md:
  - Ændringer i fase 1's tabeller: `products` → `CHECK (kind IN ('lunch','takeaway'))`, `payments` → `CHECK (purpose IN ('lunch','takeaway'))`, `pos_items` → `CHECK (sales_type IN ('lunch','other','takeaway'))` og ny kolonne `pickup_hub_id uuid NULL FK → hubs`. Gamle CHECK-regler droppes og erstattes ved navn.
  - `takeaway_pickup_settings`: `sales_point_id` uuid PK FK → `sales_points`; `enabled boolean NOT NULL DEFAULT false`; `window_start time NOT NULL`; `window_end time NOT NULL` med `CHECK (window_start < window_end)`; `slot_minutes smallint NOT NULL DEFAULT 15` med `CHECK (slot_minutes IN (5,10,15,20,30,60))`; `order_cutoff time NOT NULL DEFAULT '14:00'` med `CHECK (order_cutoff <= window_start)`; `horizon_days smallint NOT NULL DEFAULT 5` med `CHECK (horizon_days BETWEEN 1 AND 14)`; `updated_at timestamptz NOT NULL`.
  - `takeaway_pickup_weekdays`: PK (`sales_point_id`, `iso_weekday`), FK → `takeaway_pickup_settings`, `CHECK (iso_weekday BETWEEN 1 AND 7)`.
  - `takeaway_closed_dates`: PK (`sales_point_id`, `closed_date`), FK → `takeaway_pickup_settings`, `note text NULL`.
  - `takeaway_offerings`: PK (`sales_point_id`, `product_id`), FK'er og en trigger, der afviser produkter, hvor `kind <> 'takeaway'`.
  - `takeaway_sold_out`: PK (`sales_point_id`, `product_id`, `sold_out_date`), `marked_by uuid NOT NULL FK → users`, `marked_at timestamptz NOT NULL`.
  - `takeaway_orders`: `id` uuid PK; `payment_id uuid NOT NULL UNIQUE FK → payments`; `sales_point_id uuid NOT NULL FK → sales_points` med en trigger, der kræver lighed med `payments.sales_point_id`; `pickup_at timestamptz NOT NULL`; `pickup_date date GENERATED ALWAYS AS ((pickup_at AT TIME ZONE 'Europe/Copenhagen')::date) STORED`; `order_number smallint NULL` med `CHECK (order_number BETWEEN 1 AND 999)`; `fulfilment_status text NULL` med `CHECK (fulfilment_status IN ('paid','ready','collected','not_collected'))`; `created_at timestamptz NOT NULL`; `UNIQUE (sales_point_id, pickup_date, order_number)`; `CHECK ((order_number IS NULL) = (fulfilment_status IS NULL))`; partielt indeks `(sales_point_id, pickup_date, pickup_at) WHERE fulfilment_status IS NOT NULL` og `(pickup_date) WHERE fulfilment_status IN ('paid','ready')`.
  - `takeaway_order_lines`: `id` uuid PK; `order_id uuid NOT NULL FK → takeaway_orders`; `product_id uuid NOT NULL FK → products`; `quantity smallint NOT NULL` med `CHECK (quantity BETWEEN 1 AND 20)`; `unit_price_ore integer NOT NULL` med `CHECK (unit_price_ore > 0)`; `UNIQUE (order_id, product_id)`; udskudt constraint-trigger (`DEFERRABLE INITIALLY DEFERRED`), der ved commit kræver, at summen af `quantity * unit_price_ore` er lig med `payments.amount_ore`, og at det samlede antal er højst 20.
  - `takeaway_status_changes`: `id` uuid PK; `order_id uuid NOT NULL FK`; `from_status text NULL`; `to_status text NOT NULL` (`paid`/`ready`/`collected`/`not_collected`); `actor text NOT NULL` (`staff`/`system`); `actor_user_id uuid NULL FK → users` med `CHECK ((actor = 'staff') = (actor_user_id IS NOT NULL))`; `changed_at timestamptz NOT NULL`; `undone_at timestamptz NULL`; indeks `(order_id, changed_at DESC)`.
  - `takeaway_order_counters`: PK (`sales_point_id`, `pickup_date`), `last_number smallint NOT NULL`.
  - En udskudt constraint-trigger på `takeaway_orders` (`DEFERRABLE INITIALLY DEFERRED`), der afviser `fulfilment_status IS NOT NULL`, hvis der ikke findes en række i `payment_confirmations` for `payment_id` (C2).
  - Alle FK'er er `ON DELETE RESTRICT`.

  (FR-005, FR-006, FR-013, FR-014, FR-022–FR-026, FR-028, C9)
- [X] T006 [P] Tilføj `danishLocalToUtc(date, time)` i `backend/src/lib/time.js` med `Intl.DateTimeFormat` og `Europe/Copenhagen` (ingen ny pakke), og udvid `backend/tests/unit/time.test.js`: kl. 16.00 den 2026-10-23 giver `2026-10-23T14:00:00Z`, og kl. 16.00 den 2026-10-26 giver `2026-10-26T15:00:00Z`. `formatDanish` viser begge som 16.00 (FR-029, SC-009, R5)
- [X] T007 [P] Opret `backend/src/modules/takeaway/status.js` og `backend/tests/unit/takeaway-status.test.js`:
  - `deriveStatus(paymentStatus, fulfilmentStatus)`: `pending` + NULL → `awaiting_payment`; `declined`/`cancelled`/`expired` + NULL → `failed`; `confirmed` + `paid`/`ready`/`collected`/`not_collected` → samme værdi.
  - Danske visningsnavne: Afventer betaling, Betalt, Klar til afhentning, Udleveret, Ikke afhentet og Ikke gennemført, og `message` med næste skridt for `failed` (afvist: "Prøv igen, eller vælg en anden betalingsmetode"; udløbet: "Betalingen blev ikke gennemført i tide. Bestil igen").
  - `formatOrderNumber(42) === 'T-042'`.

  (FR-016, FR-017, FR-033, R4, R6)
- [X] T008 [P] Skriv enhedstesten `backend/tests/unit/takeaway-slots.test.js` (skal fejle, før T009 er lavet) med fast ur og opsætningen kl. 15.00–17.00, 15 min, frist 14.00, 5 dage og ugedag 1–5:
  - 8 tidspunkter fra 15.00 til 16.45 på en hverdag.
  - Kl. 13.59 i dag er i dag med; kl. 14.00 er i dag væk.
  - Fredag kl. 15.00 giver mandag–fredag i næste uge som de 5 dage. Lørdag og søndag er aldrig med.
  - En lukkedag springes over og tæller ikke med i horisonten.
  - Kl. 16.00 er `14:00Z` den 23/10 og `15:00Z` den 26/10-2026.
  - `isSelectable(settings, pickupAt, now)` er falsk for et tidspunkt uden for listen.

  (FR-005, FR-006, FR-029, SC-009, C11)
- [X] T009 Opret `backend/src/modules/takeaway/slots.js` med `listPickupDays(settings, weekdays, closedDates, now)` og `isSelectable(…)` som beskrevet i research R5, så T008 består (FR-005, FR-006, FR-029)
- [X] T010 [P] Opret `backend/src/modules/takeaway/schemas.js` med zod `.strict()` for alle request bodies, query-parametre og path-parametre i `openapi-takeaway.yaml`. `TakeawayOrderCreate`: `salesPointId` uuid, `pickupAt` ISO 8601, `method` `card`/`mobilepay`/`apple_pay`, `lines` 1–20 elementer med `productId` uuid og `quantity` 1–20; samme `productId` to gange og mere end 20 stk. i alt giver 400. `TakeawaySettings`: `HH:MM`, `slotMinutes` i (5,10,15,20,30,60), `horizonDays` 1–14 og `windowStart < windowEnd` (FR-004, FR-010, FR-026, C7, R14)
- [X] T011 Opret `backend/seed/takeaway.js` og kald den fra `backend/seed/index.js` (idempotente upserts):
  - 10 produkter med `kind = 'takeaway'`: *Dagens varme ret HUB1/HUB2/HUB3*, *Dagens vegetarret HUB1/HUB2/HUB3*, *Globetrotter*, *Sprout*, *Homebound* og *Dagens kage*, hver med en kort beskrivelse.
  - Priser 4.000 øre for `internal` og `external` fra 2026-01-01.
  - `takeaway_pickup_settings` med `enabled = true` for kantinen i HUB1, HUB2 og HUB3: 15:00–17:00, 15 min, frist 14:00, 5 dage og ugedag 1–5. Kayīs og Madboderne får ingen række.
  - `takeaway_offerings`: hver kantine udleverer sin HUB's to dagens retter, de tre specialiteter og kagen.

  (FR-005, FR-009, FR-025, C10, data-model.md "Seed")
- [X] T012 [P] Opret `backend/tests/helpers/takeaway.js` med hjælpere til testene: `seedTakeaway()` (som T011, men med styrbare datoer), `createOrder(user, overrides)` og `createPaidOrder(user, overrides)` via API'et og `FakeNetsGateway` (`outcome = charged`) og `setClockDanish(date, time)` (C11)
- [X] T013 Opret `backend/src/modules/takeaway/index.js`, der registrerer takeaways routere under `/api/takeaway`, `/api/staff/takeaway` og `/api/admin/takeaway` (tomme indtil videre) og starter jobs. Kald den fra `backend/src/app.js` og `backend/src/server.js` uden at ændre fase 1's routere (FR-034, C8)

**Checkpoint**: `npm test` består med de nye enhedstests. Seed giver 10 takeaway-retter og tre
kantiner med takeaway slået til, og kontrakten er flettet.

---

## Phase 3: User Story 1 – Gæsten bestiller og betaler takeaway til et afhentningstidspunkt (Priority: P1) 🎯 MVP

**Goal**: En logget ind gæst vælger retter, afhentningssted, -dag og -tidspunkt, betaler med kort
i Nets' testmiljø eller simuleret MobilePay eller Apple Pay og får en ordrebekræftelse, når
backenden har verificeret betalingen.

**Independent Test**: Log ind som testgæst, bestil to forskellige retter til et ledigt
tidspunkt, betal med Nets' godkendte testkort, og se ordrebekræftelsen. Afvis og annullér en
betaling, og se, at der ikke er en betalt bestilling (quickstart2.md afsnit 3, punkt 1–4, 6–7).

### Tests for User Story 1 ⚠️

> Skriv testene først. De skal fejle, før implementeringen er lavet.

- [X] T014 [P] [US1] Skriv kontrakttesten `backend/tests/contract/takeaway.contract.test.js` for gæstens 8 operationer: `GET /takeaway/pickup-options`, `GET /takeaway/menu`, `POST /takeaway/orders` (201, 200, 400, 401, 403, 409, 422, 504), `GET …/mine`, `GET …/{id}`, `POST …/{id}/verify`, `GET …/{id}/checkout` og `POST …/{id}/cancel`. Alle svar valideres mod `backend/openapi.yaml` med `tests/helpers/contract.js` (FR-034, C8, C11)
- [X] T015 [P] [US1] Skriv integrationstesten `backend/tests/integration/takeaway-order.test.js`:
  - `pickup-options` viser kun HUB'er med et salgssted, hvor `enabled = true`, standard-HUB'en først og `preselected` = det første ledige tidspunkt. Kayīs og Madboderne er ikke med.
  - `menu` viser salgsstedets aktive retter med serverens pris; en deaktiveret ret er ikke med.
  - `POST /takeaway/orders` giver 201, én `payments`-række (`pending`, `purpose = 'takeaway'`, låst `amount_ore` og `guest_type`), én `takeaway_orders`-række med `fulfilment_status` NULL og linjer med låst `unit_price_ore`.
  - Samme `Idempotency-Key` igen giver 200 og samme `orderId`. En ny nøgle, mens en takeaway-betaling afventer, giver 409 `PAYMENT_PENDING` med `pendingOrderId`. En afventende frokostbetaling blokerer ikke.
  - Et `pickupAt` uden for listen, efter fristen eller passeret giver 422 `SLOT_UNAVAILABLE`. En deaktiveret ret eller en ret, salgsstedet ikke udleverer, giver 422 `ITEM_UNAVAILABLE` med retten i `details`. Et salgssted med takeaway slået fra giver 422 `SLOT_UNAVAILABLE`. I alle tilfælde oprettes ingen betaling.
  - `lines` med 21 stk. i alt eller samme ret to gange giver 400.

  (FR-003–FR-007, FR-010, FR-013, SC-008, R3, R14)
- [X] T016 [P] [US1] Skriv integrationstesten `backend/tests/integration/takeaway-verify.test.js`:
  - Før `verify`: `status = awaiting_payment`, `canShowConfirmation = false` og `orderNumber = null`.
  - `verify` med `outcome = charged` giver `paid`, `orderNumber = 'T-001'`, `label = 'Testbetaling'`, retter, beløb, salgssted og `pickupTimeLocal`, og én hændelse `NULL → paid` med `actor = 'system'`.
  - `reserved_only` giver ét `charge` og derefter `paid`. `declined` og `cancelled` giver `failed` med en dansk `message`. Afstemningsjobbet sætter en betaling, der har afventet i 15 minutter (falsk ur), til `expired`, og bestillingen er `failed`.
  - `cancel` på en afventende betaling giver `failed`; på en betalt bestilling giver den 409 `ALREADY_SETTLED`.
  - Simuleret MobilePay og Apple Pay giver `channel = 'simulated'` og `channelLabel = 'Simuleret'`. `checkout` har `purchaseId = orderId` og `returnUrl` til `/takeaway/return?orderId=…` (K1, K2).
  - `GET /takeaway/orders/mine` viser kommende bestillinger først, derefter tidligere.

  (FR-011, FR-012, FR-015–FR-017, SC-002, C2)
- [X] T017 [P] [US1] Skriv integrationstesten `backend/tests/integration/takeaway-concurrency.test.js`: 10 samtidige `POST …/verify`, `POST /api/payments/webhooks/nets` og afstemningsjobbets `runOnce()` på samme betaling giver præcis 1 række i `payment_confirmations`, 1 `charge`-kald, 1 bestilling med `fulfilment_status = 'paid'`, 1 hændelse `NULL → paid` og ordrenummeret T-001. To betalinger til samme salgssted og dag, der bekræftes samtidig, får T-001 og T-002 (FR-013, SC-002, C2, C11, R3, R4)
- [X] T018 [P] [US1] Skriv integrationstesten `backend/tests/integration/takeaway-rollback.test.js`: Tving `onConfirmed` til at fejle (en test-hook i `purpose-handler.js`, der kaster). Efter `verify` er der ingen række i `payment_confirmations`, betalingen er `pending`, bestillingen har `fulfilment_status` NULL og intet nummer, og `takeaway_order_counters` er uændret. Et senere `verify` uden fejl bekræfter én gang. Test også, at en INSERT af linjer, hvis sum ikke passer med `payments.amount_ore`, rulles tilbage ved commit, og at en direkte `UPDATE takeaway_orders SET fulfilment_status = 'paid', order_number = 1` uden en række i `payment_confirmations` afvises ved commit (FR-012, FR-014, C2, C9, C11, R2)
- [X] T019 [P] [US1] Skriv integrationstesten `backend/tests/integration/takeaway-timeouts.test.js`:
  - `FakeNetsGateway` svarer langsommere end `NETS_TIMEOUT_MS`: `POST /takeaway/orders` giver 504, bestillingen er `awaiting_payment` og findes ikke i `GET /staff/takeaway/overview`. Et nyt kald med samme nøgle giver ikke en ny betaling. Et senere `verify` gør den færdig.
  - En anden forbindelse låser betalingsrækken (`SELECT … FOR UPDATE`), så `lock_timeout` udløses under `verify`: svaret er 503, og der er ingen bekræftelse og ingen betalt bestilling.

  (FR-015, C9, C10, C11)
- [X] T020 [P] [US1] Skriv integrationstesten `backend/tests/integration/takeaway-pricing.test.js`:
  - Med seed-priserne betaler den eksterne, den bekræftet interne og den angivet interne gæst 4.000 øre pr. stk.
  - Med en intern testpris på 3.000 øre (via `/api/admin/prices`) betaler den bekræftet interne gæst 3.000, og den angivet interne uden bekræftelse 4.000.
  - `price`, `amountOre`, `unitPriceOre` eller `guestType` i body giver 400, og der oprettes ingen betaling.
  - En ny pris efter oprettelsen ændrer hverken `payments.amount_ore` eller `unit_price_ore`. En gæstetype, der bekræftes, mens betalingen afventer, ændrer ikke bestillingen.

  (FR-009, FR-010, SC-008, C5, C7)
- [X] T021 [P] [US1] Skriv integrationstesten `backend/tests/integration/takeaway-auth.test.js` for gæstens operationer: uden token 401 `UNAUTHENTICATED`; personale og admin 403 `FORBIDDEN`; en anden gæsts bestilling giver 404 på `GET`, `verify`, `checkout` og `cancel` (FR-032, C7, C11)

### Implementation for User Story 1

- [X] T022 [P] [US1] Opret `backend/src/modules/takeaway/order-number.js` med `nextOrderNumber(tx, salesPointId, pickupDate)`: `INSERT INTO takeaway_order_counters … ON CONFLICT (sales_point_id, pickup_date) DO UPDATE SET last_number = takeaway_order_counters.last_number + 1 RETURNING last_number` (FR-016, R4)
- [X] T023 [US1] Opret `backend/src/modules/takeaway/purpose-handler.js` og registrér den i `index.js` med `registerPurposeHandler('takeaway', { onConfirmed, checkoutInfo })`:
  - `onConfirmed(tx, payment)`: `nextOrderNumber`, derefter `UPDATE takeaway_orders SET fulfilment_status = 'paid', order_number = $n WHERE payment_id = $1 AND fulfilment_status IS NULL`. Opdateres der ikke præcis én række, kastes en fejl. Indsæt hændelsen `NULL → paid` (`actor = 'system'`). Er `pickup_date` passeret, logges en kritisk fejl med `paymentId` og `orderId`.
  - `checkoutInfo(paymentId)`: `{ recordId: orderId, pagePath: '/takeaway/card/{orderId}', returnPath: '/takeaway/return?orderId={orderId}', description: 'Takeaway' }`.
  - En test-hook, der kun findes i `NODE_ENV=test`, kan få `onConfirmed` til at kaste (T018).

  (FR-011, FR-013, FR-014, C2, C8, C9, R1, R2)
- [X] T024 [US1] Opret læsedelen af `backend/src/modules/takeaway/takeaway.service.js`:
  - `getPickupOptions(user, hubId?)`: salgssteder med `enabled = true` og aktive i `locations`, grupperet pr. HUB med standard-HUB'en først, dage og tidspunkter fra `slots.js` og `preselected`.
  - `getMenu(user, salesPointId?, pickupDate?)`: salgsstedets aktive takeaway-retter med `catalog.priceFor(productId, confirmedGuestType, now)`, `available = false` og `unavailableReason = 'sold_out'` for retter i `takeaway_sold_out` den dag, `paymentMethods` efter `GatewayRouter` (med "(simuleret)") og `maxQuantity = 20`.

  (FR-001, FR-003, FR-005, FR-006, FR-009, FR-033)
- [X] T025 [US1] Opret skrivedelen af `backend/src/modules/takeaway/takeaway.service.js`:
  - `createOrder(user, body, idempotencyKey)` som T-opret i research R2: samme nøgle → eksisterende bestilling (200); anden afventende takeaway-betaling → 409 `PAYMENT_PENDING` med `pendingOrderId`; salgssted og `pickupAt` tjekkes med `slots.isSelectable` (422 `SLOT_UNAVAILABLE`); retter tjekkes for `active`, `kind = 'takeaway'`, `takeaway_offerings` og `takeaway_sold_out` (422 `ITEM_UNAVAILABLE` med `details`); pris pr. ret med `priceFor`; i én transaktion `PaymentService.start(tx, { purpose: 'takeaway', … })`, `takeaway_orders` og `takeaway_order_lines`; efter commit `PaymentService.openCheckout(paymentId)` (504 ved timeout).
  - `getOrder`, `listMine` (kommende først), `verifyOrder(via: 'return' | 'status_poll')`, `getCheckout` og `cancelOrder` med `deriveStatus` og danske `statusLabel` og `message`. Andre brugeres bestillinger giver 404.
  - Log `orderId` og `paymentId` på hver fejl-linje.

  (FR-004–FR-017, C2, C5, C7, C9, R2, R3, R14)
- [X] T026 [US1] Opret `backend/src/modules/takeaway/guest.routes.js` med de 8 gæste-endpoints fra kontrakten bag `requireAuth` og `requireRole('guest')`, valideret med `schemas.js` og headeren `Idempotency-Key` (uuid) på `POST /takeaway/orders`, og registrér routeren i `index.js` (FR-032, C7, C8)
- [X] T027 [P] [US1] Opret `frontend/src/components/takeaway/Cart.tsx` (antal med + og −, højst 20 i alt, samlet pris i kr. med `formatKr`), `PickupPicker.tsx` (ark med HUB, salgssted, dag og tidspunkt fra `PickupOptions`) og `OrderConfirmation.tsx` ("Testbetaling", "Simuleret" ved simuleret kanal, ordrenummer stort, retter og antal, beløb, sted og afhentningsdag og -tid i dansk tid) (FR-004, FR-005, FR-016, FR-033)
- [X] T028 [P] [US1] Tilføj kortet "Takeaway – bestil aftensmad" på forsiden `frontend/app/(guest)/index.tsx`, så ét tryk åbner `/takeaway`. Frokostkortene er uændrede (FR-008, R13)
- [X] T029 [US1] Opret `frontend/app/(guest)/takeaway/index.tsx` (skærm 2): menu og kurv med `Cart`, den forvalgte afhentning øverst (fx "HUB1 Kantinen · i dag · 15.00") og "Skift", der åbner `PickupPicker`. Ved et nyt salgssted eller en ny dag hentes menuen igen, og retter, der ikke kan fås, markeres i kurven. Udsolgte retter er grå og kan ikke vælges. Uden ledige tidspunkter vises "Der kan ikke bestilles takeaway lige nu" og næste mulige dag (FR-003–FR-006, FR-008, FR-033)
- [X] T030 [US1] Opret `frontend/app/(guest)/takeaway/pay.tsx` (skærm 3): overblik over retter, afhentning og samlet pris, valg af metode og "Betal". "Betal" laver et `Idempotency-Key` (uuid) og kalder `POST /api/takeaway/orders`. Ved 422 vises beskeden, og gæsten sendes tilbage til menuen med retterne markeret. Ved 409 `PAYMENT_PENDING` tilbydes "Fortsæt betalingen" og "Annullér". Derefter går appen efter `checkout.type` til `takeaway/card/[orderId]`, `simulated/[id]` eller Nets' hostede side (FR-008, FR-010, FR-015, FR-033)
- [X] T031 [P] [US1] Opret `frontend/app/(guest)/takeaway/card/[orderId].tsx` (skærm 4, kort): henter `GET /api/takeaway/orders/{id}/checkout` og viser fase 1's `TestEnvironmentBanner`, `NetsEmbeddedCheckout` og `TestCardsPanel` i samme rækkefølge som frokostens kortside. Ved `nets_hosted` vises panelet først og derefter "Gå til Nets' betalingsside" (FR-002, 001 FR-017a)
- [X] T032 [US1] Opret `frontend/app/(guest)/takeaway/return.tsx`: kalder `POST …/verify` én gang og poller `GET /api/takeaway/orders/{id}` hvert 2. sekund i op til 30 sekunder med "Betalingen afventer bekræftelse". Ved `paid` åbnes ordrebekræftelsen. Ved `failed` vises `message` med "Prøv igen". Efter 30 sekunder vises "Tjek igen" og "Annullér betalingen". Den simulerede skærm fra fase 1 kommer hertil via `returnUrl` (FR-011, FR-012, FR-015)
- [X] T033 [US1] Opret `frontend/app/(guest)/takeaway/orders/index.tsx` (mine bestillinger, kommende først, med status) og `frontend/app/(guest)/takeaway/orders/[orderId].tsx` (ordrebekræftelsen med `OrderConfirmation`, når `canShowConfirmation`, ellers status og `message`). Status hentes igen, når appen kommer i forgrunden (FR-016, FR-017, FR-018)
- [X] T034 [US1] Tæl skærmene fra forsiden til en bekræftet takeaway-bestilling for kort, simuleret MobilePay og simuleret Apple Pay (én skærm = ét trin, forsiden tælles med), og notér resultatet i `docs/test/trintaelling.md` under "Takeaway". Målet er højst 4 (FR-008, SC-001, C4)

**Checkpoint**: US1 kan demonstreres alene: en gæst kan bestille og betale takeaway og se
ordrebekræftelsen, og T014–T021 består.

---

## Phase 4: User Story 2 – Køkkenet ser betalte bestillinger og kan planlægge (Priority: P1) 🎯 MVP

**Goal**: Personalet åbner oversigten for en HUB og en dag og ser kun betalte bestillinger
grupperet efter afhentningstidspunkt med en produktionsliste. Nye betalte bestillinger dukker op
inden for 30 sekunder.

**Independent Test**: Opret tre bestillinger til to tidspunkter (to betalte og én afvist), log
ind som personale, og se, at kun de to betalte vises med den rigtige sum pr. ret (quickstart2.md
afsnit 3, punkt 5).

### Tests for User Story 2 ⚠️

- [X] T035 [P] [US2] Udvid `backend/tests/contract/takeaway.contract.test.js` med `GET /staff/takeaway/overview` (200, 400, 401, 403, 404) valideret mod `StaffOverview` (C8, C11)
- [X] T036 [P] [US2] Skriv integrationstesten `backend/tests/integration/takeaway-staff.test.js`:
  - Med to betalte bestillinger kl. 15.00 og 15.30 og én afvist, én afventende og én udløbet viser `overview` for HUB'en og i dag kun de to betalte, sorteret efter tidspunkt, med `orderNumber`, `guestName`, retter og antal og `status`. Mail og gæstetype er ikke med.
  - `production.total` og `production.bySlot` er summen af de betalte bestillinger (SC-004). En ny betalt bestilling er med i næste kald.
  - `date` en kommende dag viser bestillingerne til den dag. En ugyldig dato giver 400, et ukendt `hubId` 404.
  - Svaret har `refreshSeconds = 10` og headeren `Cache-Control: no-store`.
  - En bestilling til et salgssted, hvor takeaway senere er slået fra, er stadig med.

  (FR-012, FR-019–FR-021, FR-025, SC-003, SC-004)
- [X] T037 [P] [US2] Udvid `backend/tests/integration/takeaway-auth.test.js`: `GET /staff/takeaway/overview` uden token giver 401, og gæst og admin giver 403 (FR-032, US2 scenarie 6, R8)

### Implementation for User Story 2

- [X] T038 [US2] Opret `backend/src/modules/takeaway/staff.service.js` med `getOverview(hubId, date)`: bestillinger med `fulfilment_status IS NOT NULL` på HUB'ens salgssteder og den danske dato, grupperet og sorteret efter `pickup_at`, gæstens navn fra `users`, `canUndo`, produktionslisten pr. dag og pr. tidspunkt og dagens udsolgte retter. Standarddatoen er i dag (dansk tid) (FR-019–FR-021, FR-024, R7)
- [X] T039 [US2] Opret `backend/src/modules/takeaway/staff.routes.js` med `GET /api/staff/takeaway/overview` bag `requireAuth` og `requireRole('staff')`, `Cache-Control: no-store`, og registrér routeren i `index.js` (FR-019, FR-032, R8)
- [X] T040 [P] [US2] Opret `frontend/src/components/takeaway/StaffOrderCard.tsx` (stort ordrenummer, navn, retter og antal og status; egnet til tablet) og `frontend/src/components/takeaway/ProductionList.tsx` (antal pr. ret for dagen og pr. tidspunkt) (FR-019, FR-020, FR-033)
- [X] T041 [US2] Opret `frontend/app/(staff)/takeaway/index.tsx`: valg af HUB og dag (standard i dag), bestillinger grupperet efter tidspunkt med `StaffOrderCard`, `ProductionList` og feltet "Søg" (ordrenummer eller navn). Oversigten hentes igen hvert `refreshSeconds` sekund, mens skærmen er synlig (FR-018–FR-021, FR-033, SC-003, R7)
- [X] T042 [US2] Opdatér `frontend/app/_layout.tsx`, så rollen `staff` får menupunktet "Takeaway" til `(staff)/takeaway` i stedet for fase 1's side uden opgaver (FR-032, C7)

**Checkpoint**: MVP'en (US1 + US2) er færdig: gæsten bestiller og betaler, og køkkenet ser kun
betalte bestillinger. T035–T037 består.

---

## Phase 5: User Story 3 – Personalet opdaterer status og markerer udsolgte retter (Priority: P2)

**Goal**: Personalet markerer "Klar" og "Udleveret" og kan fortryde den seneste markering samme
dag. Kl. 00.00 dansk tid bliver bestillinger, der ikke er udleveret, "Ikke afhentet". Personalet
kan markere en ret som udsolgt for en dag.

**Independent Test**: Markér en betalt bestilling som klar og derefter som udleveret, og se, at
status skifter i oversigten og hos gæsten. Markér en ret som udsolgt, og se, at den ikke kan
vælges i menuen (quickstart2.md afsnit 3, punkt 8–10).

### Tests for User Story 3 ⚠️

- [X] T043 [P] [US3] Skriv integrationstesten `backend/tests/integration/takeaway-staff-actions.test.js`:
  - `ready` på `paid` giver `ready`; `ready` igen giver 200 uden ny hændelse; `ready` på `collected` giver 409 `INVALID_STATUS_CHANGE`.
  - `collect` fra `paid` og fra `ready` giver `collected` med `collectedAt`. `collect` igen giver 409 `ALREADY_COLLECTED`. To samtidige `collect` giver én 200 og én 409, og der er én aktiv hændelse `→ collected`.
  - `undo` efter `collect` giver den tidligere status (`paid` eller `ready`) og `collectedAt = null`; `undo` igen efter `ready` giver `paid`; `undo` derefter giver 409 `NOTHING_TO_UNDO`. Systemets `NULL → paid` kan ikke fortrydes.
  - `undo` dagen efter (falsk ur) giver 409 `PICKUP_DAY_OVER`.
  - En bestilling, der ikke er betalt, giver 404 på `ready`, `collect` og `undo`. Hændelserne har `actor_user_id`.
  - Gæstens `GET /takeaway/orders/{id}` viser den nye status.

  (FR-017, FR-022, SC-010, R6)
- [X] T044 [P] [US3] Skriv integrationstesten `backend/tests/integration/takeaway-not-collected.test.js` med falsk ur: `collect` kl. 23.59.59 dansk tid på afhentningsdagen giver 200 (også efter afhentningstidsrummet); kl. 00.00.00 giver 409 `PICKUP_DAY_OVER`. Jobbets `runOnce()` sætter `paid` og `ready` fra i går til `not_collected` med en hændelse (`actor = 'system'`) og rører ikke `collected` eller dagens bestillinger. To samtidige `runOnce()` giver én hændelse pr. bestilling (FR-023, GAP G4, R6)
- [X] T045 [P] [US3] Skriv integrationstesten `backend/tests/integration/takeaway-sold-out.test.js`: `PUT …/sold-out/{productId}` giver 204 og er idempotent; menuen viser retten med `available = false`; en ny bestilling med retten giver 422 `ITEM_UNAVAILABLE` og ingen betaling; en betalt bestilling med retten er uændret og står stadig i `overview.soldOut` og `production`; `DELETE` gør retten tilgængelig igen; en ret, salgsstedet ikke udleverer, giver 404 (FR-007, FR-024, US3 scenarie 6)
- [X] T046 [P] [US3] Udvid `backend/tests/contract/takeaway.contract.test.js` og `backend/tests/integration/takeaway-auth.test.js` med `ready`, `collect`, `undo` og `sold-out` (`PUT` og `DELETE`): svar valideres mod `StaffOrder` og `Error`; uden token 401; gæst og admin 403 (FR-032, C8, C11)

### Implementation for User Story 3

- [X] T047 [US3] Tilføj `markReady`, `markCollected` og `undoLast` i `backend/src/modules/takeaway/staff.service.js` som overgangene i data-model.md, "Tilstande": betingede `UPDATE … WHERE fulfilment_status IN (…) AND pickup_date = $today`, `FOR UPDATE` ved fortryd, hændelser i `takeaway_status_changes` med `actor = 'staff'` og `actor_user_id`, og 409-koderne `INVALID_STATUS_CHANGE`, `ALREADY_COLLECTED`, `PICKUP_DAY_OVER` og `NOTHING_TO_UNDO` med danske beskeder (fx "Allerede udleveret") (FR-022, FR-023, R6)
- [X] T048 [US3] Tilføj `markSoldOut` og `unmarkSoldOut` i `backend/src/modules/takeaway/staff.service.js`: kræver en række i `takeaway_offerings` (ellers 404), `INSERT … ON CONFLICT DO NOTHING` med `marked_by` og `marked_at`, og `DELETE` (FR-024)
- [X] T049 [US3] Tilføj `POST /api/staff/takeaway/orders/{id}/ready`, `…/collect`, `…/undo` og `PUT`/`DELETE /api/staff/takeaway/sales-points/{salesPointId}/sold-out/{productId}?date=` i `backend/src/modules/takeaway/staff.routes.js` bag `requireRole('staff')` (FR-022, FR-024, FR-032)
- [X] T050 [P] [US3] Opret `backend/src/modules/takeaway/not-collected-job.js` med `runOnce()` og `start()` (hvert 5. minut, `pg_try_advisory_lock` med sin egen nøgle): `UPDATE takeaway_orders SET fulfilment_status = 'not_collected' WHERE fulfilment_status IN ('paid','ready') AND pickup_date < $today RETURNING id` og én hændelse pr. bestilling med `actor = 'system'`. Start jobbet fra `index.js` (FR-023, C10, R6)
- [X] T051 [US3] Udvid `frontend/src/components/takeaway/StaffOrderCard.tsx` med knapperne "Klar", "Udleveret" og "Fortryd" (kun når `canUndo`), og `frontend/app/(staff)/takeaway/index.tsx` med et panel "Udsolgt i dag" pr. salgssted, hvor en ret slås til og fra. Efter hvert tryk hentes oversigten med det samme, og 409-beskeder vises på dansk (FR-022, FR-024, FR-033, SC-010)

**Checkpoint**: Status, fortryd, "Ikke afhentet" og udsolgt virker, og T043–T046 består.

---

## Phase 6: User Story 4 – Admin vedligeholder takeaway-retter, priser og afhentningstider (Priority: P3)

**Goal**: Admin slår takeaway til og fra pr. salgssted, vælger retter og sætter afhentningstider,
frist, horisont og lukkedage. Retter og priser vedligeholdes i fase 1's stamdata-administration.

**Independent Test**: Log ind som admin, deaktivér en ret og ændr afhentningstiderne for HUB3, og
se, at næste bestilling bruger de nye stamdata, mens tidligere bestillinger er uændrede
(quickstart2.md afsnit 3, punkt 12).

### Tests for User Story 4 ⚠️

- [X] T052 [P] [US4] Skriv integrationstesten `backend/tests/integration/takeaway-admin.test.js`:
  - `GET /admin/takeaway/sales-points` viser alle salgssteder; Kayīs og Madboderne med `enabled = false` og `settings = null`.
  - `PUT …/settings` med `enabled = false` fjerner salgsstedet fra `pickup-options`, mens betalte bestillinger står i `overview`. Nye tider gælder kun nye bestillinger. `windowEnd` før `windowStart`, `orderCutoff` efter `windowStart` og `slotMinutes = 7` giver 400.
  - `PUT …/offerings` erstatter listen; et produkt med `kind = 'lunch'` giver 400.
  - `POST` og `DELETE …/closed-dates` fjerner og genåbner dagen i `pickup-options`.
  - En takeaway-ret deaktiveret med `PATCH /api/admin/products/{id}` forsvinder fra menuen, og en ny pris via `/api/admin/prices` bruges ved næste bestilling. Tidligere bestillinger har stadig deres retter, beløb, salgssted og tidspunkt.
  - Admin opretter en takeaway-ret med `POST /api/admin/products` (`kind = 'takeaway'`) og en pris med `POST /api/admin/prices`, og retten kan vælges i `PUT …/offerings` og bestilles.

  (FR-025, FR-026, US4 scenarie 1–2)
- [X] T053 [P] [US4] Udvid `backend/tests/contract/takeaway.contract.test.js` og `backend/tests/integration/takeaway-auth.test.js` med de 5 admin-operationer: svar valideres mod `AdminTakeawaySalesPoint` og `Error`; uden token 401; gæst og personale 403 (FR-032, US4 scenarie 3, C8)

### Implementation for User Story 4

- [X] T054 [US4] Opret `backend/src/modules/takeaway/admin.service.js` med `listSalesPoints()`, `putSettings(salesPointId, settings)` (upsert af `takeaway_pickup_settings` og `takeaway_pickup_weekdays` i én transaktion), `putOfferings(salesPointId, productIds)` (erstat i én transaktion; kun `kind = 'takeaway'`), `addClosedDate` og `removeClosedDate`. Ingen funktion rører `takeaway_orders` (FR-025, FR-026, C9)
- [X] T055 [US4] Opret `backend/src/modules/takeaway/admin.routes.js` med de 5 admin-operationer fra kontrakten bag `requireAuth` og `requireRole('admin')`, og registrér routeren i `index.js` (FR-025, FR-026, FR-032)
- [X] T056 [P] [US4] Opret `frontend/app/(admin)/takeaway/index.tsx` (alle salgssteder pr. HUB med takeaway til/fra) og `frontend/app/(admin)/takeaway/[salesPointId].tsx` (ugedage, tidsrum, interval, frist, horisont, retter som afkrydsning og lukkedage med note). Fejl vises på dansk pr. felt (FR-025, FR-026, FR-033)
- [X] T057 [P] [US4] Udvid fase 1's produktside i `frontend/app/(admin)/` med valget `kind` = Frokost eller Takeaway ved oprettelse og et filter på type, og tilføj menupunktet "Takeaway" for admin i `frontend/app/_layout.tsx` (FR-025, 001 FR-026)

**Checkpoint**: Admin kan styre takeaway pr. salgssted, og T052–T053 består.

---

## Phase 7: User Story 5 – Takeaway indgår i datagrundlaget til Tableau (Priority: P3)

**Goal**: Appens takeaway-bestillinger står i `reporting` med HUB, salgssted, gæstetype, metode,
kanal, beløb, tidspunkter og status. Historiske takeaway-salg importeres som takeaway og tælles
ikke som frokost.

**Independent Test**: Gennemfør testbestillinger i to HUB'er, importér kassedataene for
september, og åbn udtrækket som `tableau_reader` (quickstart2.md afsnit 8).

### Tests for User Story 5 ⚠️

- [X] T058 [P] [US5] Udvid `backend/tests/fixtures/build-fixtures.js` (fase 1) med to små anonymiserede HUB2-filer: `kassedata-takeaway-i-total.xlsx` (takeaway-PLU'erne står både i *PLU rapport Total* og i takeaway-arkene) og `kassedata-takeaway-kun-ark.xlsx` (kun i takeaway-arkene). Begge har *Dagens varme ret HUB1*, *Dagens vegetarret HUB3*, *Globetrotter* og *Dagens kage* med kendte summer og samme kolonner som de rigtige filer (T004) (FR-031, C11)
- [X] T059 [P] [US5] Skriv enhedstesten `backend/tests/unit/takeaway-sheets-reader.test.js`: læseren finder takeaway-PLU'erne, udleder `pickupHubCode` "HUB1" og "HUB3" af varenavnet og `null` for *Globetrotter* og *Dagens kage*, og en fil uden takeaway-ark giver en tom liste (FR-031, R9)
- [X] T060 [P] [US5] Skriv integrationstesten `backend/tests/integration/takeaway-import.test.js`:
  - Begge fixtures importeres til de forventede summer uden dobbelttælling. Takeaway-PLU'erne har `pos_items.sales_type = 'takeaway'` og `pickup_hub_id` sat eller NULL.
  - Frokostsummerne (PLU 378 og 381) er uændrede, og ingen takeaway-række tælles som frokost.
  - Appens `payments`, `takeaway_orders` og `takeaway_order_lines` er uændrede (checksum før og efter).
  - Findes de rigtige filer i `/data/kassedata`, afstemmes takeaway i september til 1.128 stk. og 4.510.000 øre. Ellers springes testen over med en besked.

  (FR-031, SC-007, C5, C6)
- [X] T061 [P] [US5] Skriv integrationstesten `backend/tests/integration/takeaway-reporting.test.js`:
  - En betalt takeaway-bestilling med to linjer giver to rækker i `v_sales` med `sales_type = 'Takeaway'`, `source = 'App'`, `is_test = 'Ja'`, `quantity` og linjebeløb, og ingen række som "Frokost". `v_daily_sales` tæller den ikke som frokost.
  - `v_takeaway_orders` har én række pr. bestilling i alle statusser med HUB, salgssted, gæstetype, metode, kanal, beløb, `ordered_at_local`, `pickup_at_local`, `collected_at_local` og status på dansk (Udleveret og Ikke afhentet kan skelnes).
  - Historiske takeaway-rækker har `pickup_hub` fra varenavnet eller "Ukendt".
  - Som `tableau_reader`: `SELECT` på `v_takeaway_orders` virker, og `INSERT` giver "permission denied".

  (FR-028, FR-030, SC-006, GAP G4, C5, C6)

### Implementation for User Story 5

- [X] T062 [US5] Opret `backend/src/adapters/pos/TakeawaySheetsReader.js`: læser *PLU rapport Take Away Specialities* (PLU, varenavn, antal og beløb inkl. moms i øre) og *Take Away Varegruppe rapport* (sum til afstemning) og udleder `pickupHubCode` med mønsteret `HUB[1-3]` i varenavnet. Kolonnenavnene tages fra T004 (FR-031, R9)
- [X] T063 [US5] Udvid `backend/src/adapters/pos/XlsxExportAdapter.js` og `backend/src/modules/import/import.service.js`: Når takeaway-arkene findes, upsertes takeaway-PLU'erne i `pos_items` med `sales_type = 'takeaway'` og `pickup_hub_id` (opslag på `hubs.code`). Salgstallene tages fra *PLU rapport Total*, og kun PLU'er, der mangler dér, indsættes fra takeaway-arket i `historical_monthly_sales`. Summen fra *Take Away Varegruppe rapport* sammenlignes og skrives i importens resultatlinje. Filer uden arkene importeres som i fase 1 (FR-031, SC-007, R9)
- [X] T064 [US5] Opret migrationen `backend/migrations/007_takeaway_reporting.js`:
  - `CREATE OR REPLACE VIEW reporting.v_sales` med fase 1's kolonner i samme rækkefølge og to nye til sidst, `pickup_hub` og `fulfilment_status`. Frokostgrenen beholder `purpose = 'lunch'` (K3). En ny gren giver én række pr. linje i en bestilling med `fulfilment_status IS NOT NULL`. Historiske PLU'er med `sales_type = 'takeaway'` vises som "Takeaway".
  - `reporting.v_takeaway_orders` som i data-model.md, "Reporting", med danske visningsnavne og "Ukendt" for manglende værdier.
  - `GRANT SELECT` på det nye view til `tableau_reader`, kun hvis rollen findes.

  (FR-028, FR-030, C5, C6, R10)
- [ ] T065 [US5] Importér de rigtige kassefiler fra `data/kassedata/`, afstem takeaway i september (1.128 stk. og 4.510.000 øre) og frokost (25.458 frokoster og 81.367.550 øre), og notér resultatet og om takeaway stod i *PLU rapport Total* i `docs/test/import-afstemning.md` under "Takeaway" (SC-007, C6)

  Status 2026-12-10: Afventer de rigtige kassefiler i `data/kassedata/`. Testen i `takeaway-import.test.js` afstemmer automatisk, når de findes.
- [X] T066 [P] [US5] Udvid `docs/tableau/README.md` med `v_takeaway_orders`, kolonnerne `pickup_hub` og `fulfilment_status` i `v_sales`, og en note om, at historisk takeaway bogføres i HUB2, mens `pickup_hub` viser afhentnings-HUB'en, hvor varenavnet har den. Dashboardets visning a–d er uændret (FR-027, FR-030, GAP G6)

**Checkpoint**: Alle fem takeaway-historier virker hver for sig.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Tests på tværs, belastningstest, demo, dokumentation og promptlog.

- [ ] T067 [P] Skriv integrationstesten `backend/tests/integration/takeaway-logging.test.js`: En bestilling med simuleret MobilePay, `verify` og en udlevering køres med `log-capture`. Loggen indeholder ikke adgangskoden, JWT'en, mobilnummeret eller `NETS_SECRET_KEY`, og fejl-linjer har `requestId`, `paymentId` og `orderId` (C7, C10, C11)
- [ ] T068 [P] Udvid `backend/tests/contract/auth-matrix.test.js` (fase 1 T094): `/staff/*` giver 403 for gæst og admin, `/takeaway/*` giver 403 for personale og admin, og `/admin/takeaway/*` giver 403 for gæst og personale. Alle 19 takeaway-operationer giver 401 uden token (FR-032, C7, C11)
- [ ] T069 [P] Opret `load/k6/takeaway.js` som research R12: `constant-arrival-rate` med 30 bestillinger pr. minut i 5 minutter efter 1 minuts opvarmning (pickup-options, menu, bestilling med `Idempotency-Key`, verify og 3 × `GET /api/takeaway/orders/{id}` med tagget `name:takeaway_status`) og 3 personale-VU'er, der henter `overview` hvert 10. sekund med tagget `name:staff_overview`. Tærskler: `http_req_duration{name:takeaway_status}: ['p(95)<2000']`, `http_req_duration{name:staff_overview}: ['p(95)<2000']` og `http_req_failed: ['rate<0.01']`. Brug `SEED_LOAD_USERS=true` (FR-035, SC-005, C4)
- [ ] T070 Kør k6 med `CARD_GATEWAY=fake` (`docker compose --profile load run --rm k6 run /scripts/takeaway.js`), og skriv `docs/test/k6-takeaway.md` med p95 for begge tags, fejlrate, bestillinger pr. minut, hardware og `load/results/takeaway-summary.json` (FR-035, SC-005, C11)
- [ ] T071 [P] Gennemgå de danske tekster og fejlbeskeder for takeaway (hvad gik galt, og hvad gør brugeren nu), og afprøv gæstens skærme på iPhone og personalets og admins skærme på tablet og computer. Notér resultatet med skærmbilleder i `docs/test/ui-gennemgang.md` under "Takeaway" (FR-033, C4)
- [ ] T072 Gennemfør demoforløbet i `.specify/quickstart2.md`, afsnit 3, på iPhone og tablet på fremvisningsnetværket, og dokumentér det med skærmbilleder i `docs/test/takeaway-demo.md`: godkendt og afvist testkort i Nets' testmiljø, simuleret MobilePay og Apple Pay, køkkenets oversigt inden for 30 s, Klar, Udleveret og Fortryd, udsolgt og en tjek mod BPMN TO-BE (ingen scanning og ingen indtastning for køkkenet) (FR-002, FR-018, FR-021, SC-001, SC-003, SC-010, C3, C11)
- [ ] T073 Opdatér `README.md` med et afsnit om takeaway: testdata (tre kantiner, 10 retter), personalets oversigt, admins takeaway-side, "Ikke afhentet"-jobbet, k6 for takeaway og importen af takeaway-arkene (C10)
- [ ] T074 Gentag den friske kloning (fase 1 T101) med fase 2 med: `docker compose up --build` giver healthy services og takeaway-seed, og `docker compose run --rm api npm test` består. Notér resultatet i `docs/test/frisk-kloning.md` (C10, C11)
- [ ] T075 Udvid testrapporten `docs/test/README.md` med links til `fase2-forudsaetninger.md` (T001), `takeaway-kassedata.md` (T004), trintælling (T034), importafstemning (T065), `k6-takeaway.md` (T070), UI-gennemgang (T071), `takeaway-demo.md` (T072), frisk kloning (T074) og testresultatet fra `npm test` (C11)
- [ ] T076 Opdatér promptloggen `docs/prompts/2026-12-08-speckit-workflow-fase1-2.md` med `/speckit-implement` for fase 2 og egne ændringer. Hvis noget er ændret undervejs, opdateres spec2.md, plan2.md, tasks2.md, data-model.md og `openapi-takeaway.yaml` samlet (C12)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Fase 1's kerne**: Se "Forudsætning fra fase 1". Uden den kan intet i fase 2 begynde.
- **Setup (T001–T004)**: T001 først. T002–T004 kan laves parallelt.
- **Foundational (T005–T013)**: Kræver Setup. T005 først. T008 skrives før T009, og T009 kræver
  T006. T011 og T012 kræver T005. T013 kræver T005–T010.
- **US1 (T014–T034)**: Kræver Foundational. T023 kræver T022. T024 → T025 → T026. Frontend
  T029–T033 kræver T026 og T027.
- **US2 (T035–T042)**: Kræver Foundational og en betalt bestilling, dvs. US1's backend
  (T022–T026). Frontend T041 kræver T039 og T040.
- **US3 (T043–T051)**: Kræver US2's `staff.service.js` og `staff.routes.js` (T038–T039). T047 →
  T048 → T049. T050 kan laves parallelt.
- **US4 (T052–T057)**: Kræver Foundational. T052's test af næste bestilling og `overview` kræver
  T025 og T038.
- **US5 (T058–T066)**: Kræver fase 1's T083–T089. T061 kræver T025. T065 kræver de rigtige
  kassefiler i `data/kassedata/` og T062–T064.
- **Polish (T067–T076)**: Kræver de ønskede historier. T072 kræver US1–US3. T074 og T075 sidst,
  og T076 helt til sidst.

### User Story Dependencies

```text
Fase 1-kerne → Setup → Foundational ─┬─ US1 ── US2 ── US3     (MVP = US1 + US2)
                                     ├─ US4 (test af næste bestilling efter US1)
                                     └─ US5 (appdata-test efter US1; import kræver fase 1 US5)
                                                    └──────────── Polish
```

### Within Each User Story

- Testene skrives og fejler før implementeringen.
- Migration → service → routes → frontend.
- Story færdig og checkpoint tjekket, før den næste prioritet.

### Parallel Opportunities

- **Setup**: T002, T003 og T004.
- **Foundational**: T006, T007, T008 og T010, derefter T011 og T012.
- **US1**: Testene T014–T021. T022 og frontendkomponenterne T027–T028, mens T023–T026 laves. T031
  ved siden af T030.
- **US2**: T035–T037 og T040.
- **US3**: T043–T046 og T050.
- **US4**: T052–T053 og T056–T057.
- **US5**: T058–T061 og T066.
- **Polish**: T067–T069 og T071.
- **Med 5 i gruppen efter Foundational**: US1-backend, US1-frontend, US2 + US3 (køkkenet), US4
  (admin) og US5 (import og Tableau).

---

## Parallel Example: User Story 1

```bash
# Alle tests for US1 samtidigt:
Task: "T014 Kontrakttest takeaway.contract.test.js"
Task: "T015 Integrationstest takeaway-order.test.js"
Task: "T016 Integrationstest takeaway-verify.test.js"
Task: "T017 Integrationstest takeaway-concurrency.test.js"
Task: "T018 Integrationstest takeaway-rollback.test.js"
Task: "T019 Integrationstest takeaway-timeouts.test.js"
Task: "T020 Integrationstest takeaway-pricing.test.js"
Task: "T021 Integrationstest takeaway-auth.test.js"

# Backend og frontend samtidigt:
Task: "T022 order-number.js"
Task: "T027 Cart.tsx, PickupPicker.tsx, OrderConfirmation.tsx"
Task: "T028 Takeaway-kort på forsiden"
```

## Parallel Example: User Story 3

```bash
Task: "T043 takeaway-staff-actions.test.js"
Task: "T044 takeaway-not-collected.test.js"
Task: "T045 takeaway-sold-out.test.js"
Task: "T050 not-collected-job.js"
```

---

## Implementation Strategy

### MVP First (US1 + US2)

1. Fase 1's kerne er færdig (T001 tjekker det).
2. Setup + Foundational (T002–T013).
3. US1 → validér med Nets' testkort og de simulerede metoder.
4. US2 → validér køkkenets oversigt på en tablet.
5. **Stop og demonstrér** (quickstart2.md afsnit 3, punkt 1–7).

### Incremental Delivery

1. MVP (US1 + US2).
2. + US3 (status, fortryd, "Ikke afhentet" og udsolgt).
3. + US4 (admin) og US5 (import og Tableau) parallelt.
4. Polish: tests på tværs, k6, demo, README, frisk kloning, testrapport og promptlog.

### Tidsplan frem mod 16/12

Fase 2 laves efter fase 1's MVP og deler dagene med fase 1's US3–US5.

| Dato | Mål |
|---|---|
| 11/12 | Setup og Foundational for fase 2 (T001–T013), mens fase 1's MVP gøres færdig |
| 12/12 | MVP for takeaway: US1 og US2 (T014–T042) |
| 13/12 | US3, US4 og US5 (T043–T066) |
| 14/12 | k6 og demo på fremvisningsnetværket (T067–T072) |
| 15/12 | README, frisk kloning, testrapport og promptlog (T073–T076) |

---

## Dækning af princip 11 (plan2.md, "Teststrategi (princip 11)")

| Række i Teststrategi | Tasks |
|---|---|
| En testbetaling vises først som betalt efter verificering | T016, T036 |
| Afventende, afviste og annullerede betalinger | T016, T036 |
| Manglende svar fra betalingsgatewayen | T019 |
| Databasen svarer ikke | T019 |
| Fejl under bekræftelsen ruller alt tilbage | T018 |
| Gentagne og samtidige bekræftelser giver én bekræftelse og højst én betalt bestilling | T015, T017, T043 |
| Intern og ekstern pris; pris eller gæstetype fra klienten | T020, T015 |
| 401, 403 og de øvrige fejlkoder | T014, T021, T035, T037, T046, T053, T068 |
| Import og adskillelse mellem historiske data og appens testdata | T059, T060, T061 |
| Tidspunkter, frist, horisont og vintertid | T006, T008, T015 |
| Udsolgt, deaktiveret og ikke udleveret | T015, T045 |
| Køkkenets oversigt og produktionsliste | T036 |
| Klar, Udleveret og Fortryd | T043 |
| "Ikke afhentet" | T044 |
| Admin og stamdata | T052 |
| Data og Tableau | T061 |
| Logs uden følsomme data | T067 |
| Belastningstest (SC-005) | T069, T070 |

## Dækning af krav (spec2.md)

| Krav | Tasks |
|---|---|
| FR-001–FR-002 (profil og betaling fra fase 1) | T001, T023–T026, T031 |
| FR-003–FR-008 (menu, afhentning, frist, trin) | T008–T010, T015, T024–T025, T027–T030, T034 |
| FR-009–FR-015 (pris og betaling) | T016–T020, T022–T025, T030, T032 |
| FR-016–FR-018 (ordrebekræftelse og gæstens oversigt) | T007, T016, T027, T033 |
| FR-019–FR-021 (køkkenets oversigt) | T036, T038–T041 |
| FR-022–FR-024 (status, "Ikke afhentet", udsolgt) | T043–T051 |
| FR-025–FR-027 (administration) | T011, T052–T057, T066 |
| FR-028–FR-031 (data, udtræk og import) | T004, T058–T066 |
| FR-032 (roller) | T021, T037, T046, T053, T068 |
| FR-033 (dansk og enheder) | T027–T033, T040–T041, T051, T056, T071 |
| FR-034 (selvstændigt modul) | T002, T013 |
| FR-035 (svartid) | T069–T070 |
| SC-001–SC-010 | SC-001 T034/T072 · SC-002 T016–T019 · SC-003 T036/T041/T072 · SC-004 T036 · SC-005 T069–T070 · SC-006 T061 · SC-007 T060/T065 · SC-008 T015/T020 · SC-009 T006/T008 · SC-010 T043/T051/T072 |
