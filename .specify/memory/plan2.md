# Implementation Plan: Fase 2 – Takeaway med forudbetaling og afhentningstidspunkt

**Branch**: `Kena` (feature `002-takeaway`) | **Date**: 2026-12-09 | **Spec**: [spec2.md](./spec2.md)

**Input**: Feature specification from `.specify/memory/spec2.md` (opdateret 2026-12-09 efter
`/speckit-clarify`)

**Constitution**: versionsforslag 2.0.0 (`.specify/memory/constitution.md`, afventer gruppens
godkendelse)

**Bygger på**: [plan.md](./plan.md) og [data-model-fase1.md](../data-model-fase1.md) (fase 1 og
den fælles kerne)

**Designfiler**: [research.md](../research.md) · [data-model.md](../data-model.md) ·
[contracts/openapi-takeaway.yaml](./contracts/openapi-takeaway.yaml) ·
[quickstart2.md](../quickstart2.md)

Erstatter planen fra 2026-12-07, som brugte de gamle navne (`outlets`, `lessees`) og de gamle
FR-numre.

## Summary

Gæsten bestiller en eller flere takeaway-retter, vælger afhentningssted, -dag og -tidspunkt og
betaler med kort, MobilePay eller Apple Pay med den samme profil og den samme betaling som frokost
i fase 1. Der er ingen saldo og ingen egen betalingsløsning.

Takeaway er et nyt modul, `takeaway`. Det genbruger fase 1's brugere, bekræftede gæstetype,
HUB'er, salgssteder, produkter, priser og `PaymentService` og registrerer sin egen
formålshandler. Backenden opretter betalingen og bestillingen i én databasetransaktion med låst
pris og gæstetype. Bestillingen bliver først betalt i den transaktion, hvor `PaymentService.verify()`
bekræfter betalingen efter at have hentet status hos Nets eller den simulerede gateway. Gentagne
og samtidige bekræftelser giver én betalingsbekræftelse, én betalt bestilling og ét ordrenummer
("T-042").

Personalet ser betalte bestillinger pr. HUB og dag, grupperet efter afhentningstidspunkt, med en
produktionsliste, der opdateres hvert 10. sekund. Personalet markerer "Klar" og "Udleveret" og kan
fortryde den seneste markering samme dag. Kl. 00.00 dansk tid bliver bestillinger, der ikke er
udleveret, "Ikke afhentet". Admin slår takeaway til og fra pr. salgssted og sætter retter,
afhentningstider, frist og horisont. Takeaway kommer med i `reporting.v_sales` og et nyt view, og
importen markerer de historiske takeaway-salg uden at tælle dem som frokost.

## Technical Context

**Language/Version**: Node.js 22 LTS (JavaScript, ESM) i backenden; TypeScript i
Expo-frontenden. Som fase 1.

**Primary Dependencies**: De samme som fase 1 (Express 5, `pg`, `node-pg-migrate`, `zod`,
`swagger-ui-express`, `jsonwebtoken`, `bcrypt`, `pino`, `exceljs`; Expo Router og React Native
Web). Fase 2 tilføjer ingen nye pakker. Tidszonen håndteres med `Intl` (research R5).

**Storage**: PostgreSQL 17. Migrationerne `006_takeaway.js` og `007_takeaway_reporting.js` efter
fase 1's `001`–`005`.

**Testing**: Vitest og Supertest mod testdatabasen med `FakeNetsGateway` og fase 1's styrbare ur
(`lib/clock.js`). k6 til belastningstest. Swagger UI og Insomnia til manuel test.

**Target Platform**: Docker Compose. PWA på iPhone (gæst) og på tablet eller computer
(personale og admin).

**Project Type**: Webapplikation (frontend, REST API og database)

**Performance Goals**: Opslag af bestillinger og betalingsstatus og køkkenets oversigt under 2 s
(p95) ved 30 bestillinger pr. minut (krav: mindst 22, FR-035, SC-005). En ny betalt bestilling
vises i køkkenet inden for 30 s (FR-021, SC-003).

**Constraints**:

- Ingen kortdata på egen server. Kun Nets' testmiljø eller tydeligt mærket simulering.
- Beløb i øre. UTC i databasen og dansk tid i brugerfladen og i afhentningsopsætningen.
- Ingen ændring af frokostens adfærd eller af betydningen af fase 1's tabeller (C8, FR-034).
- Danske tekster og engelske navne i kode.
- Timeouts som fase 1: Nets 8 s; databasen 3 s for forbindelse, 5 s `statement_timeout` og 2 s
  `lock_timeout`. En afventende betaling udløber efter 15 minutter.

**Scale/Scope**:

- Ca. 51 retter og 23 bestillinger pr. dag (KD-TA sep 2026), 10 retter og 3 takeaway-salgssteder i
  testdata.
- 3 roller, 9 nye skærme og 19 nye API-operationer.

**NEEDS CLARIFICATION**: Ingen. Spec'en blev afklaret 2026-12-09. To ting tjekkes under
implementeringen, og planen virker i begge tilfælde:

- om takeaway også står i arket *PLU rapport Total* (research R9)
- om takeaway i dag udleveres i én HUB eller i alle tre (stamdata, spec Assumptions)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Princip | Hvordan planen overholder det | Status |
|---|---|---|---|
| 1 | Sporbarhed | Planen bygger kun det, spec2 kræver (FR-001–FR-035). Der er ingen kapacitetsstyring, notifikationer, annullering af betalte bestillinger eller rapporter i appen (spec, Uden for omfanget). Hver operation i kontrakten nævner sit FR, og hvert research-afsnit nævner sine FR'er. Tasks skal henvise til FR'er. | ✅ |
| 2 | Betalingsstatus bekræftes af Nets | Takeaway bruger fase 1's `PaymentService.verify()` uændret: rækkelås, status hos gatewayen, tjek af reference og beløb, `charge` med `Idempotency-Key` og `payment_confirmations` med PK på `payment_id`. Bestillingen bliver `paid` i samme transaktion (`onConfirmed`). Afventende, afviste, annullerede og udløbne betalinger giver ingen ordrebekræftelse og vises ikke for køkkenet. Simulerede metoder verificeres hos den simulerede gateway efter de samme regler (præciseringen 2026-12-09). | ✅ |
| 3 | Digital betalingsbekræftelse | Princippet gælder frokost. Takeaway viser en ordrebekræftelse med "Testbetaling" (og "Simuleret"), ordrenummer, retter, beløb, sted og tid (FR-016). Der er ingen scanning og intet godkendelsestrin for køkkenet (FR-018). Personalet finder bestillingen ud fra ordrenummer eller navn. | ✅ |
| 4 | Hurtigt og enkelt | Højst 4 skærme, også når forsiden tælles med (research R13). Det første ledige tidspunkt er forvalgt. Danske fejlbeskeder med næste skridt (`Error.message`, `TakeawayOrder.message`). k6: 30 bestillinger pr. minut og p95 < 2 s for statusopslag og køkkenets oversigt (research R12). Brugerfladen afprøves på mobil, tablet og computer. | ✅ |
| 5 | Data og priser | Prisen slås op med `catalog.priceFor` ud fra den bekræftede gæstetype. Det strikse skema afviser `price`, `amountOre`, `unitPriceOre` og `guestType` med 400. Beløb, stykpriser og gæstetype låses ved oprettelsen. `timestamptz` i UTC; afhentningsopsætningen er dansk klokkeslæt og omregnes pr. dato (R5, SC-009). Kilde og Testbetaling står i `payments` som i fase 1. Importen skriver kun i sine egne tabeller. Manglende værdier vises som "Ukendt". | ✅ |
| 6 | Tableau og måling før og efter | Visning a–d ændres ikke. `reporting.v_sales` får takeaway som `sales_type = 'Takeaway'` og to nye kolonner til sidst. Fase 1's frokostgrene i `v_sales` og `v_daily_sales` filtrerer på `purpose = 'lunch'` (K3), så september stadig giver 25.458 frokoster. Takeaway i september afstemmes til 1.128 stk. og 4.510.000 øre (SC-007). `v_takeaway_orders` skelner udleverede og ikke afhentede bestillinger (GAP G4). | ✅ |
| 7 | Sikkerhed, roller og betaling | Fase 1's middleware: `requireRole('guest')` for `/takeaway/*`, `requireRole('staff')` for `/staff/takeaway/*` og `requireRole('admin')` for `/admin/takeaway/*` (R8). 401 og 403 testes for alle 19 operationer. Alt input valideres med zod. Ingen nye secrets. Personalet ser kun gæstens navn. Betalingsmetoderne er de samme som i fase 1 (R11), og alle bestillinger viser "Testbetaling". Personalets markering af udsolgt (FR-024) er en del af at opdatere takeaway-bestillingerne for dagen og ændrer ikke stamdata som retter og priser, som kun admin vedligeholder. | ✅ |
| 8 | Lagdelt arkitektur | Expo-PWA → Express REST API → PostgreSQL. Takeaway er modulet `backend/src/modules/takeaway` med egne tabeller, routes og jobs. Det kalder kun andre modulers services (`users`, `locations`, `catalog`, `payments`) og skriver aldrig i deres tabeller. Kontrakten [openapi-takeaway.yaml](./contracts/openapi-takeaway.yaml) tilføjer kun nye paths og flettes ind i `backend/openapi.yaml`. Betalings- og retur-siden kommer fra takeaways `checkoutInfo` (K1–K2). Fase 3 kan tilføjes på samme måde. | ✅ |
| 9 | Dataintegritet | Tabeller i 3NF med PK og FK (data-model.md). Betaling, bestilling og linjer oprettes i én transaktion, og bekræftelse, betalt bestilling og ordrenummer skrives i én transaktion (afsnittet "Én databasetransaktion"). En udskudt trigger holder summen af linjerne lig med betalingens beløb. Beløb er `integer` i øre. Versionerede migrationer. Tre bevidste afvigelser fra 3NF er begrundet i data-model.md. | ✅ |
| 10 | Drift med én kommando | Ingen nye services. Takeaway kører i `api`, og migrationer og seed kører ved opstart som i fase 1. "Ikke afhentet"-jobbet kører i API-processen med `pg_try_advisory_lock`. Timeouts som fase 1. Fejl logges med tid, `requestId`, `paymentId` og `orderId`. Seed giver takeaway-retter, priser og afhentningsopsætning for de tre kantiner. | ✅ |
| 11 | Test | Alle punkter i princippet er dækket for takeaway (afsnittet "Teststrategi (princip 11)"). k6-rapport for takeaway. Demoforløbet mod Nets' testmiljø dokumenteres. Testene skal bestå før merge til main. | ✅ |
| 12 | AI og ejerskab | Promptloggen `docs/prompts/2026-12-08-speckit-workflow-fase1-2.md` opdateres med trin 2.3 Plan. Spec, plan, datamodel og kontrakt for fase 2 er skrevet samlet i dag. K1–K7 er rettet i fase 1's filer efter gruppens godkendelse (2026-12-09). | ✅ |

**Gate-resultat**: Bestået. Princip 6 og 8 forudsatte tre rettelser i fase 1's kerne (K1–K3).
De er rettet i fase 1's filer 2026-12-09 (afsnittet "Afhængigheder af fase 1") og ændrer ikke
frokostens adfærd. `/speckit-analyze` fandt fire mere (K4–K7), som er rettet samme dag.
Simuleringen af MobilePay og Apple Pay gælder først, når gruppen har vedtaget versionsforslag 2.0.0
(som i fase 1).

**Re-check efter Phase 1 design**: Datamodellen og kontrakten ændrer ikke vurderingen. To valg er
noteret: Afhentningen står på menuskærmen, så takeaway holder sig inden for 4 trin, også når
forsiden tælles med (R13; FR-008 er rettet efter `/speckit-analyze`). 422 bruges for et
tidspunkt eller en ret, der ikke længere kan vælges (R14).

**Forbehold**: Constitution 2.0.0 er endnu ikke vedtaget. Planen tjekkes igen, hvis forslaget
ændres.

## Project Structure

### Documentation (this feature)

```text
.specify/
├── research.md              # Phase 0 (fase 2)
├── data-model.md            # Phase 1 (fase 2)
├── quickstart2.md           # Phase 1 (fase 2)
├── research-fase1.md, data-model-fase1.md, quickstart.md   # fase 1
└── memory/
    ├── constitution.md
    ├── spec2.md             # fase 2
    ├── plan2.md             # denne fil
    ├── tasks2.md            # /speckit-tasks 2026-12-09, T001–T076
    ├── checklists/requirements-fase2.md
    └── contracts/
        ├── openapi-core.yaml        # fase 1 og fælles kerne
        └── openapi-takeaway.yaml    # fase 2
```

### Source Code (repository root)

Kun nye filer og de filer i fase 1, der udvides. Resten af strukturen står i plan.md.

```text
backend/
├── openapi.yaml                     # + takeaway-paths og de udvidede enums
├── migrations/
│   ├── 006_takeaway.js              # nye CHECK-værdier, pos_items.pickup_hub_id, takeaway-tabeller, triggere
│   └── 007_takeaway_reporting.js    # v_sales erstattes (+ takeaway-gren), v_takeaway_orders, GRANT
├── seed/
│   ├── index.js                     # kalder takeaway.js (udvidet)
│   └── takeaway.js                  # 10 retter, priser, afhentningsopsætning og retter pr. kantine
├── src/
│   ├── lib/time.js                  # + danishLocalToUtc(date, time) (udvidet)
│   ├── adapters/pos/
│   │   ├── XlsxExportAdapter.js     # kalder TakeawaySheetsReader, når arkene findes (udvidet)
│   │   └── TakeawaySheetsReader.js  # de to takeaway-ark i HUB2 Kantinen-filerne
│   └── modules/takeaway/
│       ├── index.js                 # registrerer handler, routere og job
│       ├── takeaway.service.js      # menu, pickup-options, createOrder, getOrder, listMine, verify, checkout, cancel
│       ├── purpose-handler.js       # onConfirmed (betalt + ordrenummer) og checkoutInfo (K1)
│       ├── slots.js                 # tidspunkter, frist og horisont i dansk tid
│       ├── order-number.js          # tæller pr. salgssted og dag
│       ├── staff.service.js         # overview, ready, collect, undo, sold-out
│       ├── admin.service.js         # settings, offerings, closed-dates
│       ├── not-collected-job.js     # "Ikke afhentet" efter kl. 00.00 dansk tid
│       ├── status.js                # udledt status og danske visningsnavne
│       ├── schemas.js               # zod strict
│       ├── guest.routes.js          # /api/takeaway/*  (guest)
│       ├── staff.routes.js          # /api/staff/takeaway/*  (staff)
│       └── admin.routes.js          # /api/admin/takeaway/*  (admin)
└── tests/
    ├── unit/                        # takeaway-slots, takeaway-status, takeaway-sheets-reader
    ├── integration/                 # takeaway-order, -verify, -concurrency, -rollback, -timeouts,
    │                                # -pricing, -auth, -staff, -not-collected, -admin, -import, -reporting
    ├── contract/takeaway.contract.test.js
    └── fixtures/kassedata-takeaway.xlsx    # lille anonymiseret HUB2-fil med takeaway-arkene

frontend/
├── app/
│   ├── (guest)/index.tsx            # + kortet "Takeaway – bestil aftensmad" (udvidet)
│   ├── (guest)/takeaway/index.tsx   # skærm 2: menu, kurv og forvalgt afhentning med "Skift"
│   ├── (guest)/takeaway/pay.tsx     # skærm 3: overblik, metode og "Betal"
│   ├── (guest)/takeaway/card/[orderId].tsx   # skærm 4 for kort: fase 1's NetsEmbeddedCheckout og TestCardsPanel
│   ├── (guest)/takeaway/return.tsx  # verify og polling, derefter ordrebekræftelsen
│   ├── (guest)/takeaway/orders/index.tsx     # mine bestillinger
│   ├── (guest)/takeaway/orders/[orderId].tsx # ordrebekræftelse og status
│   ├── (staff)/takeaway/index.tsx   # oversigt, produktionsliste, Klar/Udleveret/Fortryd, udsolgt
│   ├── (admin)/takeaway/index.tsx   # salgssteder med takeaway til/fra
│   └── (admin)/takeaway/[salesPointId].tsx   # tider, frist, horisont, retter, lukkedage
│   # (guest)/simulated/[id].tsx fra fase 1 genbruges uændret (går til returnUrl)
└── src/components/takeaway/         # Cart, PickupPicker, OrderConfirmation, StaffOrderCard, ProductionList

load/k6/takeaway.js
```

**Structure Decision**: Takeaway er ét backend-modul og én route-gruppe pr. rolle i frontenden,
som princip 8 og fase 1's plan ("Udvidelse med fase 2 og fase 3") beskriver. Fase 1's filer
udvides kun dér, hvor fase 1 selv forudser det, eller hvor det står i "Afhængigheder af fase 1".

## Moduler og grænser

| Modul | Ansvar i fase 2 | Ejer tabellerne | Må kalde |
|---|---|---|---|
| `takeaway` (nyt) | Menu, afhentning, bestilling, ordrebekræftelse, køkkenets oversigt, status, udsolgt, afhentningsopsætning, "Ikke afhentet"-job | `takeaway_pickup_settings`, `takeaway_pickup_weekdays`, `takeaway_closed_dates`, `takeaway_offerings`, `takeaway_sold_out`, `takeaway_orders`, `takeaway_order_lines`, `takeaway_status_changes`, `takeaway_order_counters` | `users` (gæstetype, navn), `locations` (HUB'er og salgssteder), `catalog` (`priceFor`, produkter), `payments` (`start`, `verify`, `cancel`, `registerPurposeHandler`) |
| `payments` (fase 1) | Uændret; kalder takeaways handler i bekræftelsens transaktion | Som fase 1 | Som fase 1 |
| `catalog` (fase 1) | Takeaway-retter er produkter med `kind = 'takeaway'`; admin bruger `/admin/products` og `/admin/prices` | Som fase 1 | – |
| `import` (fase 1) | Klassificerer takeaway-PLU'er og læser takeaway-arkene (R9) | Som fase 1 (+ `pos_items.pickup_hub_id`) | `TakeawaySheetsReader` |
| `reporting` | `v_sales` med takeaway og `v_takeaway_orders` | – | Læser alle tabeller |

`payments` kender ikke `takeaway`. Takeaway læser betalingens status, beløb, gæstetype, metode og
kanal gennem `payments`' service og skriver kun i sine egne tabeller.

## Afhængigheder af fase 1

Fase 1 er ikke bygget endnu. Planen fandt tre små huller i kernen, som ville have tvunget
takeaway til at bygge dele af kernen igen. Gruppen godkendte rettelserne, og de er indarbejdet i
fase 1's filer 2026-12-09. `/speckit-analyze` fandt yderligere fire (K4–K7), som er rettet på samme
måde. Ingen af dem ændrer frokostens adfærd, ud over at frokost ikke længere blokeres af en
afventende takeaway-betaling (K4).

| # | Hul | Rettelse i fase 1 (udført) | Filer |
|---|---|---|---|
| K1 | `PaymentService.start()` har ingen retur-adresse eller tekst pr. formål. Frokostens `/lunch/return` vil blive brugt for takeaway | `registerPurposeHandler(purpose, { onConfirmed, checkoutInfo })`, hvor `checkoutInfo(paymentId)` giver `{ recordId, pagePath, returnPath, description }`. `openCheckout()` (K5) bruger den efter commit til `pageUrl`, `returnUrl` og teksten til Nets. Frokost giver `/pay/{purchaseId}`, `/lunch/return?purchaseId=…` og "Frokost" | plan.md ("Moduler og grænser", "Adapter-interfaces", "Udvidelse med fase 2 og fase 3"), tasks.md T029, T030, T045, research-fase1.md R3 |
| K2 | `Checkout.purchaseId` og `SimulatedCheckout.purchaseId` er frokost-navne, og den simulerede rute ved ikke, hvilken post en takeaway-betaling hører til | Feltet beskrives som "id på formålets post (frokostkøb eller takeaway-bestilling)" og udfyldes med `recordId` fra `checkoutInfo`. Navnet beholdes, så frokost er uændret | openapi-core.yaml (`Checkout`, `SimulatedCheckout`), tasks.md T030, T044 |
| K3 | `reporting.v_sales` og `v_daily_sales` tæller hver bekræftet appbetaling som én frokost | Appdelen af begge views får `WHERE purpose = 'lunch'` | data-model-fase1.md ("Reporting"), tasks.md T085, T089, plan.md ("Udvidelse med fase 2 og fase 3") |
| K4 | Frokost afviste et køb, hvis gæsten havde en hvilken som helst afventende betaling, også en takeaway-betaling, og svarede med `pendingPurchaseId` for et køb, der ikke findes | 409 `PAYMENT_PENDING` gælder kun inden for samme formål | tasks.md T038, T045, research-fase1.md ("Nyt køb"), plan.md (betalingsflow, punkt 6), openapi-core.yaml (`POST /lunch/purchases`) |
| K5 | `start()` skulle både køre i kalderens transaktion og kalde gatewayen efter commit | `start(tx, …) → { paymentId }` og `openCheckout(paymentId) → Checkout`, som modulet kalder efter commit | plan.md ("Moduler og grænser", "Adapter-interfaces", betalingsflow), tasks.md T029, T030, T045 |
| K6 | `check-contract.js` fejlede ved enhver ændring af et skema, også nye enum-værdier | Nye paths, skemaer, felter og enum-værdier er tilladt; fjernelser og ændringer er ikke | tasks.md T004 |
| K7 | Eksemplet på `Error.message` stod uden anførselstegn og gav et falsk felt i skemaet | Eksemplet står i anførselstegn | openapi-core.yaml (`Error`) |

**Udvidelser, som fase 2 selv laver** (fase 1's plan forudser dem eller de er rent additive):

- Nye værdier i `CHECK` for `products.kind`, `payments.purpose` og `pos_items.sales_type` og
  kolonnen `pos_items.pickup_hub_id` (migration 006).
- Enums i den sammenflettede kontrakt: `ProductKind`, `Payment.purpose` og `Error.code` (seks nye
  koder) og feltet `Error.pendingOrderId`.
- `lib/time.js` får `danishLocalToUtc()`. `seed/index.js` kalder `seed/takeaway.js`.
  `XlsxExportAdapter` kalder `TakeawaySheetsReader`.
- Forsiden får kortet "Takeaway", og `_layout.tsx` får menupunkterne for personale og admin.

## Gæstens flow (US1)

1. **Skærm 1, forsiden** (fase 1): Kortet "Takeaway – bestil aftensmad" åbner menuen.
2. **Skærm 2, menu**: `GET /api/takeaway/pickup-options` og `GET /api/takeaway/menu` (forvalgt
   salgssted og dag). Gæsten vælger retter og antal (FR-004). Øverst står den forvalgte afhentning,
   fx "HUB1 Kantinen · i dag · 15.00". "Skift" åbner et ark med HUB, salgssted, dag og tidspunkt
   fra pickup-options (FR-005, FR-006). Ved et nyt salgssted eller en ny dag hentes menuen igen, og
   retter, der ikke kan fås der, markeres i kurven. Udsolgte retter er grå (FR-003).
3. **Skærm 3, betal**: Overblik over retter, afhentning, samlet pris (serverens priser fra menuen)
   og metode. "Betal" laver et `Idempotency-Key` og kalder `POST /api/takeaway/orders`. Ved 422
   vises beskeden, og gæsten sendes tilbage til menuen med de berørte retter markeret.
4. **Skærm 4, betaling**: Efter `checkout.type` går appen til `takeaway/card/[orderId]` (Nets'
   formular og testkort-panelet), `simulated/[id]` eller Nets' hostede side.
5. Retur-siden `/takeaway/return?orderId=` kalder `POST …/verify` én gang og poller `GET
   /api/takeaway/orders/{id}` hvert 2. sekund i op til 30 sekunder. Ved `paid` åbner
   ordrebekræftelsen (FR-016). Ved `failed` vises `message` med "Prøv igen". Efter 30 sekunder
   vises "Tjek igen" og "Annullér betalingen" (FR-015).
6. "Mine bestillinger" viser kommende bestillinger først, derefter tidligere, med status (FR-017).

## Én databasetransaktion for betaling og bestilling (C9)

Bestillingen og betalingen skrives sammen to gange, og begge gange i én transaktion (detaljer i
[research R2](../research.md#r2-én-databasetransaktion-for-oprettelse-og-én-for-bekræftelse-c9-fr-013-fr-014)):

```text
T-opret  (POST /takeaway/orders)                       T-bekræft  (PaymentService.verify, fase 1)
BEGIN                                                  BEGIN
  valider salgssted, tidspunkt, retter, udsolgt          SELECT payments … FOR UPDATE   (afgjort → returnér)
  priceFor(ret, bekræftet gæstetype)                     gateway.getPayment → tjek reference og beløb
  INSERT payments (pending, låst beløb og gæstetype)     gateway.charge (Idempotency-Key = payments.id)
  INSERT takeaway_orders (fulfilment_status NULL)        INSERT payment_confirmations (PK payment_id)
  INSERT takeaway_order_lines (låst stykpris)            UPDATE payments SET status = 'confirmed'
COMMIT  ← udskudt trigger: sum(linjer) = beløb            onConfirmed (takeaway):
openCheckout → createPayment (efter commit, 8 s)           næste ordrenummer (tæller, rækkelås)
                                                           UPDATE takeaway_orders SET 'paid', nummer
                                                             WHERE payment_id = $1 AND fulfilment_status IS NULL
                                                             (præcis 1 række, ellers fejl)
                                                           INSERT takeaway_status_changes (NULL → paid, system)
                                                         COMMIT  ← en fejl ruller alt tilbage
```

- Der findes aldrig en betaling uden en bestilling, en bestilling uden en betaling eller en betalt
  bestilling uden en bekræftet betaling (FR-014).
- Fejler gatewaykaldet efter T-opret, er betalingen `pending` uden `gateway_payment_id`.
  Afstemningsjobbet sætter den `expired` efter 15 minutter, og bestillingen er "Ikke gennemført"
  (FR-015).
- Fejler `onConfirmed`, er betalingen stadig `pending` og bestillingen uden nummer. Det næste
  `verify()` (retur-siden, webhooket, statusopslaget eller jobbet) prøver igen. Er beløbet trukket
  hos Nets, går det ikke tabt: `charge` er idempotent, og jobbet bekræfter betalingen.

## Idempotens ved gentagne bekræftelser (C2, C11, FR-013)

Se tabellen i [research R3](../research.md#r3-idempotens-ved-gentagne-og-samtidige-bekræftelser-c2-c11-fr-013-fr-015).
Kort fortalt:

- **Ny bestilling**: `Idempotency-Key` og `UNIQUE (user_id, idempotency_key)` på `payments`. Samme
  nøgle giver 200 med samme bestilling. En anden nøgle, mens en takeaway-betaling afventer, giver
  409 `PAYMENT_PENDING` med `pendingOrderId`, og appen tilbyder "Fortsæt betalingen" eller
  "Annullér". En afventende frokostbetaling blokerer ikke takeaway.
- **Bekræftelse**: Rækkelåsen og PK på `payment_confirmations` (fase 1), `UNIQUE (payment_id)` på
  `takeaway_orders` og betingelsen `fulfilment_status IS NULL` i `onConfirmed`. 10 samtidige
  `verify` + webhook + job giver én bekræftelse, ét `charge`, én betalt bestilling og ét
  ordrenummer.
- **Personalets tryk**: Betingede `UPDATE`s. To samtidige "Udleveret" giver 200 og 409
  `ALREADY_COLLECTED`.

## Køkkenets oversigt: endpoints og rolle-tjek (US2, US3)

Alle endpoints under `/api/staff/takeaway` ligger bag `requireAuth` og `requireRole('staff')`
(fase 1 T017). Uden token giver de 401 `UNAUTHENTICATED`. Gæst og admin giver 403 `FORBIDDEN`
(research R8). Personalet ser alle HUB'er og vælger selv HUB og dag.

| Metode og sti | Formål | Regler | FR |
|---|---|---|---|
| `GET /staff/takeaway/overview?hubId=&date=` | Betalte bestillinger grupperet og sorteret efter afhentningstidspunkt, produktionsliste for dagen og pr. tidspunkt, udsolgte retter | Kun `fulfilment_status IS NOT NULL`. `date` er en dansk dato (standard i dag); kommende dage kan vælges. `refreshSeconds = 10`, `Cache-Control: no-store` | FR-019–FR-021, FR-024 |
| `POST /staff/takeaway/orders/{id}/ready` | Klar til afhentning | `paid → ready`; `ready` igen er 200 uden ændring; ellers 409 `INVALID_STATUS_CHANGE` | FR-022 |
| `POST /staff/takeaway/orders/{id}/collect` | Udleveret | `paid`/`ready → collected` kun på afhentningsdagen; 409 `ALREADY_COLLECTED` eller `PICKUP_DAY_OVER` | FR-022, FR-023 |
| `POST /staff/takeaway/orders/{id}/undo` | Fortryd seneste markering | Den seneste aktive hændelse fra personalet samme dag; 409 `NOTHING_TO_UNDO` eller `PICKUP_DAY_OVER` | FR-022 |
| `PUT` og `DELETE /staff/takeaway/sales-points/{spId}/sold-out/{productId}?date=` | Udsolgt til og fra | Idempotent. Kun retter, salgsstedet udleverer (ellers 404). Gælder kun nye bestillinger | FR-024 |

Bestillinger, der ikke er betalt, giver 404 på personalets endpoints, så de ikke kan ses eller
ændres (FR-012). Hver markering gemmes i `takeaway_status_changes` med `actor_user_id`.

Tabletten henter oversigten hvert 10. sekund og med det samme efter hvert tryk (research R7). Feltet
"Søg" filtrerer på ordrenummer og navn i appen (FR-018). Knapperne er store nok til en tablet i
køkkenet, og "Fortryd" står ved den seneste markering (`canUndo`).

## Administration (US4)

- `GET /admin/takeaway/sales-points`: alle salgssteder med `enabled`, opsætning, retter og
  lukkedage.
- `PUT /admin/takeaway/sales-points/{id}/settings`: takeaway til/fra, ugedage, tidsrum,
  interval, frist og horisont (FR-005, FR-006, FR-025, FR-026).
- `PUT /admin/takeaway/sales-points/{id}/offerings`: hvilke retter salgsstedet udleverer.
- `POST` og `DELETE /admin/takeaway/sales-points/{id}/closed-dates`: lukkedage.
- Retter og priser oprettes med fase 1's `/admin/products` (`kind = 'takeaway'`) og
  `/admin/prices`.

Alt ligger bag `requireRole('admin')`. Ingen ændring rører oprettede bestillinger, fordi
bestillingen har sit eget salgssted, tidspunkt og låste linjer (FR-025).

## Import og Tableau (US5)

Se research R9 og R10 og data-model.md, "Reporting". Kort fortalt:

- Takeaway-PLU'er fra arket *PLU rapport Take Away Specialities* bliver `sales_type = 'takeaway'`,
  og afhentnings-HUB'en udledes af varenavnet. Tallene tages fra *PLU rapport Total*, og kun PLU'er,
  der mangler dér, indsættes fra takeaway-arket. Så tælles intet to gange.
- `v_sales` har frokost (kun `purpose = 'lunch'`), takeaway (én række pr. linje) og historiske
  data med de nye kolonner `pickup_hub` og `fulfilment_status`. `v_takeaway_orders` har én række
  pr. bestilling.
- Afstemning: september 2026 giver 1.128 takeaway-stk. og 4.510.000 øre, og frokost er uændret
  25.458 og 81.367.550 øre (SC-007).

## Teststrategi (princip 11)

Vitest og Supertest mod testdatabasen med `FakeNetsGateway` og falsk ur. Testene genbruger fase 1's
hjælpere og ligger i `backend/tests/`.

| Punkt i princip 11 | Automatiske tests for takeaway | FR/SC |
|---|---|---|
| En testbetaling vises først som betalt efter verificering | `takeaway-verify`: Før `verify` er status `awaiting_payment`, `canShowConfirmation = false`, intet ordrenummer, og bestillingen er ikke i `overview`. Efter `verify` med `outcome = charged` er den `paid` med "T-001" og står i `overview`. API'et har ingen måde at melde "betalt" fra klienten | FR-011, FR-016, FR-019, SC-002 |
| Afventende, afviste og annullerede betalinger | Gatewayen svarer `reserved_only` (og trækkes derefter), `declined` og `cancelled`. Afvist og annulleret giver `failed` med en dansk `message` og ingen række i `overview`. Afstemningsjobbet med falsk ur sætter en betaling, der har afventet i 15 minutter, til `expired`, og bestillingen er `failed`. `cancel` på en afventende betaling giver `failed` | FR-012, FR-015, FR-017, SC-002 |
| Manglende svar fra betalingsgatewayen | `takeaway-timeouts`: `FakeNetsGateway` er langsommere end `NETS_TIMEOUT_MS`. `POST /takeaway/orders` giver 504, bestillingen er `awaiting_payment` og ikke i `overview`. Et senere `verify` gør den færdig, og et nyt "Betal" med samme nøgle giver ikke en ny betaling | FR-015, C10 |
| Databasen svarer ikke | `takeaway-timeouts`: En anden forbindelse låser betalingsrækken, så `lock_timeout` udløses. Svaret er 503, der er ingen bekræftelse og ingen betalt bestilling | FR-014, C9, C10 |
| Fejl under bekræftelsen ruller alt tilbage | `takeaway-rollback`: `onConfirmed` får en fejl (tælleren låst eller en tvungen exception). Efter `verify` er der ingen række i `payment_confirmations`, betalingen er `pending`, bestillingen har intet nummer og ingen status, og tælleren er uændret. Et senere `verify` bekræfter én gang | FR-014, C9 |
| Gentagne og samtidige bekræftelser giver én bekræftelse og højst én betalt bestilling | `takeaway-concurrency`: 10 samtidige `verify`, webhooket og afstemningsjobbet på samme betaling giver 1 række i `payment_confirmations`, 1 `charge`-kald, 1 bestilling med `fulfilment_status = 'paid'`, 1 hændelse `NULL → paid` og ordrenummeret T-001. To betalinger, der bekræftes samtidig til samme salgssted og dag, får T-001 og T-002. Samme `Idempotency-Key` to gange giver samme bestilling. To samtidige "Udleveret" giver 200 og 409 | FR-013, FR-022, SC-002 |
| Intern og ekstern pris; pris eller gæstetype fra klienten | `takeaway-pricing`: Med seed-priserne betaler begge 4.000 øre pr. stk. Med en intern testpris på 3.000 øre betaler den bekræftede interne gæst 3.000, og en gæst, der har angivet intern uden bekræftelse, betaler 4.000. `price`, `amountOre`, `unitPriceOre` eller `guestType` i body giver 400, og der oprettes ingen betaling. En prisændring efter oprettelsen ændrer ikke bestillingen. En gæstetype, der bekræftes, mens betalingen afventer, ændrer ikke bestillingen | FR-009, FR-010, SC-008 |
| 401, 403 og de øvrige fejlkoder | `takeaway-auth`: Alle 19 operationer uden token giver 401. Rollematricen: gæst på `/staff/*` og `/admin/*` giver 403, personale på `/takeaway/*` og `/admin/*` giver 403, admin på `/takeaway/*` og `/staff/*` giver 403. En anden gæsts bestilling giver 404. `takeaway.contract.test.js` validerer alle svar (200/201/204/400/401/403/404/409/422/503/504) mod kontrakten og `Error`-formatet | FR-032, C7, C8 |
| Import og adskillelse mellem historiske data og appens testdata | `takeaway-import`: En lille HUB2-fil med takeaway-arkene importeres i to varianter: takeaway står i *PLU rapport Total*, og takeaway står kun i takeaway-arket. Begge giver de forventede summer uden dobbelttælling. Afhentnings-HUB'en udledes af "Dagens varme ret HUB1", og *Globetrotter* får "Ukendt". Frokostsummerne er uændrede. Appens takeaway-bestillinger er uændrede (checksum før og efter). `v_sales` skelner Kilde, Testbetaling og salgstype | FR-031, SC-007, C5, C6 |

**Øvrige tests for spec'ens regler**:

| Regel | Test | FR/SC |
|---|---|---|
| Tidspunkter, frist og horisont | `takeaway-slots` (enhed): 15.00–16.45 i skridt på 15 min; ingen tidspunkter for i dag efter kl. 14.00; 5 åbne dage, ingen weekend og ingen lukkedag. `takeaway-order`: `pickupAt` uden for listen, efter fristen eller passeret giver 422 `SLOT_UNAVAILABLE` | FR-005, FR-006, SC-008 |
| Vintertid | Kl. 16.00 er `14:00Z` den 23/10 og `15:00Z` den 26/10-2026 og vises som 16.00. `pickup_date` er den danske dato | FR-029, SC-009 |
| Udsolgt, deaktiveret, ikke udleveret | 422 `ITEM_UNAVAILABLE` før betalingen; en betalt bestilling er uændret, når retten bagefter markeres udsolgt | FR-007, FR-024 |
| Køkkenets oversigt | `takeaway-staff`: sortering efter tidspunkt, produktionslisten er summen af betalte bestillinger (SC-004), en ny betalt bestilling er med i næste kald, og kommende dage kan vælges | FR-019–FR-021, SC-003, SC-004 |
| Klar, Udleveret og Fortryd | `ready` to gange er 200; `collect` fra `paid` og `ready`; fortryd giver den tidligere status og intet udleveringstidspunkt; fortryd dagen efter giver 409; systemets `paid` kan ikke fortrydes | FR-022 |
| "Ikke afhentet" | `takeaway-not-collected` med falsk ur: udlevering kl. 23.59.59 giver 200; kl. 00.00.00 giver 409 `PICKUP_DAY_OVER`; jobbet sætter `not_collected` én gang, også ved to samtidige kørsler | FR-023 |
| Admin og stamdata | `takeaway-admin`: takeaway slået fra fjerner salgsstedet fra pickup-options, mens betalte bestillinger står i `overview`; nye tider gælder kun nye bestillinger; `window_end` før `window_start` giver 400 | FR-025, FR-026 |
| Data og Tableau | `takeaway-reporting`: hver betalt bestilling står i `v_takeaway_orders` med alle felter fra SC-006; takeaway er ikke med som frokost i `v_sales`; `INSERT` som `tableau_reader` giver "permission denied" | FR-028, FR-030, SC-006 |
| Logs uden følsomme data | En testkørsel med bestilling og betaling: loggen indeholder ikke token, adgangskode eller mobilnummer | C7 |

**Belastningstest (SC-005)**: `load/k6/takeaway.js` som i [research R12](../research.md#r12-belastningstest-c4-fr-035-sc-005).
Resultatet fra `load/results/takeaway-summary.json` står i testrapporten.

**Manuelt**: demoforløbet i [quickstart2.md](../quickstart2.md) afsnit 3 mod Nets' testmiljø
med skærmbilleder, trintælling (SC-001) og afprøvning på iPhone, iPad og computer.

**Før merge til main**: `docker compose run --rm api npm test` skal bestå, og resultatet står i
pull requesten.

## Drift og logning (C10)

- Ingen nye services eller miljøvariabler. "Ikke afhentet"-jobbet startes i `server.js` sammen med
  fase 1's afstemningsjob og bruger sin egen advisory lock.
- Seed (`SEED_ON_START=true`) indlæser takeaway-retterne, priser, afhentningsopsætning og retter
  pr. kantine (data-model.md, "Seed"). Det er idempotente upserts som i fase 1.
- Logning: `orderId` tilføjes til log-linjerne for takeaway. Kritiske fejl (`error`): `onConfirmed`
  fejler, summen af linjerne passer ikke, og en betaling bekræftes for en bestilling, hvis
  afhentningsdag er passeret.

## Complexity Tracking

| Tilføjelse eller afvigelse | Hvorfor den er nødvendig | Enklere alternativ, der blev fravalgt |
|---|---|---|
| K1–K7: rettelser i fase 1's kerne (udført 2026-12-09) | Uden dem kan takeaway ikke bruge `PaymentService` og den simulerede skærm, og Tableau tæller takeaway som frokost. Fase 1 er ikke bygget, så rettelserne var billige nu | En egen betalingsservice for takeaway (bryder C8 og giver to kopier af verificeringen) |
| `takeaway_status_changes` (hændelser) | Fortryd skal kende den tidligere status, og Tableau skal have udleveringstidspunktet (FR-022, GAP G4) | `previous_status` på bestillingen: kun ét skridt tilbage og ingen historik |
| "Ikke afhentet"-job | Spec'en kræver status "Ikke afhentet" fra kl. 00.00 i data (FR-023) | Kun at udlede statussen ved læsning: så står den forkert i `fulfilment_status`, og views bliver mere komplicerede |
| Afhentningen på menuskærmen | Holder takeaway inden for 4 skærme, også når forsiden tælles (C4, R13) | En egen skærm til afhentning: 5 skærme med forsiden |
