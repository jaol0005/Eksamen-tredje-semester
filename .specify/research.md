# Research: Fase 2 – Takeaway

**Date**: 2026-12-09 | **Plan**: [plan2.md](./memory/plan2.md) | **Spec**: [spec2.md](./memory/spec2.md)

Erstatter versionen fra 2026-12-07. Fase 2 bygger på fase 1's beslutninger i
[research-fase1.md](./research-fase1.md) (Nets, adaptere, verificering, timeouts, import og
Tableau). De gentages ikke her, men der henvises til dem som **F1-R1** osv. Hver beslutning har
formen Decision / Rationale / Alternatives considered.

Planen havde ingen `NEEDS CLARIFICATION` efter `/speckit-clarify` (2026-12-09). Research dækker
de valg, spec'en overlader til planen, og de steder, hvor takeaway rører fase 1's kerne.

---

## R1. Takeaway genbruger betalingskernen gennem en formålshandler (C8, FR-002, FR-034)

- **Decision**: Modulet `takeaway` bruger `PaymentService` fra fase 1 uændret i sin logik:
  - `start(tx, …)` opretter betalingen med `purpose = 'takeaway'` i den transaktion, takeaway giver,
    og `openCheckout(paymentId)` kalder gatewayen efter commit (K5).
  - `verify()`, webhooket, afstemningsjobbet, `cancel()` og `expire()` er de samme som for frokost
    (F1-R4, F1-R5).
  - Takeaway registrerer `registerPurposeHandler('takeaway', { onConfirmed })`. Handleren gør
    bestillingen betalt i samme transaktion som bekræftelsen (R2).
  - Gateways, `GatewayRouter`, de simulerede skærme og testkort-panelet genbruges (fase 1 T043,
    T044, T049–T052).

  Takeaway skriver aldrig i `payments` eller `payment_confirmations` selv. Afvist, annulleret og
  udløbet læses direkte fra `payments.status`, så takeaway behøver ingen handler for dem.
- **Tre huller i fase 1's kerne**, som blev lukket i fase 1's filer 2026-12-09 efter gruppens
  godkendelse (se plan2.md, "Afhængigheder af fase 1"):
  - **K1**: `PaymentService.start()` (fase 1 T030) har ingen parameter til retur-adressen og
    teksten til Nets. Frokostens retur-side (`/lunch/return`) må ikke bruges til takeaway.
    Rettelse: formålshandleren får `checkoutInfo(paymentId) → { recordId, pagePath, returnPath,
    description }`, som `openCheckout()` bruger efter commit. Takeaway giver `/takeaway/card/{orderId}`,
    `/takeaway/return?orderId={orderId}` og "Takeaway".
  - **K2**: `Checkout.purchaseId` og `SimulatedCheckout.purchaseId` i `openapi-core.yaml` er navne
    fra frokost. Rettelse: Feltet beskrives som "id på formålets post (frokostkøb eller
    takeaway-bestilling)" og udfyldes med `recordId` fra `checkoutInfo`. Den simulerede skærm
    bruger kun `returnUrl`.
  - **K3**: `reporting.v_sales` og `v_daily_sales` talte hver bekræftet appbetaling som én
    frokost (fase 1 T089). Uden et filter på `purpose = 'lunch'` var takeaway også blevet talt som
    frokost, hvilket strider mod FR-031 og SC-007. Rettelse: Appdelen af begge views filtrerer på
    `purpose = 'lunch'`.
- **Fire rettelser mere efter `/speckit-analyze`** (K4–K7, rettet i fase 1's filer 2026-12-09 efter
  gruppens godkendelse):
  - **K4**: Frokost afviste et køb, hvis gæsten havde en hvilken som helst afventende betaling,
    også en takeaway-betaling. Rettelse: 409 `PAYMENT_PENDING` gælder kun inden for samme formål.
  - **K5**: `start()` skulle både køre i kalderens transaktion og kalde gatewayen efter commit.
    Rettelse: `start(tx, …) → { paymentId }` og `openCheckout(paymentId) → Checkout`.
  - **K6**: Kontrollen af kontrakten (fase 1 T004) afviste nye enum-værdier. Rettelse: nye
    paths, skemaer, felter og enum-værdier er tilladt.
  - **K7**: Eksemplet på `Error.message` i `openapi-core.yaml` gav et falsk felt. Rettelse:
    anførselstegn.
- **Rationale**: Princip 8 kræver, at senere faser tilføjes som moduler, og at kernen ikke bygges
  igen. Fase 1's plan forudser netop en handler for `purpose = 'takeaway'`. De tre huller er
  små og ændrer ikke frokostens adfærd, men uden dem kan takeaway ikke genbruge kernen.
- **Alternatives considered**: En egen `TakeawayPaymentService`. Den ville kopiere verificering
  og idempotens, og to kopier kan komme ud af trit (C2). At omgå K1 og K2 i takeaway-modulet ved
  at sætte retur-adressen efter oprettelsen hos Nets. Det kræver et ekstra kald til Nets og kan
  ikke lade sig gøre for den simulerede gateway.

## R2. Én databasetransaktion for oprettelse og én for bekræftelse (C9, FR-013, FR-014)

- **Decision**: Der er to transaktioner, som for frokost (fase 1 plan, "Betalingsflow"):

  **T-opret** (`POST /takeaway/orders`, `takeaway.service.createOrder`):
  1. `BEGIN`.
  2. Validér salgssted, afhentningstidspunkt, frist, horisont, retter, udsolgt og antal (R5, R14).
  3. Slå prisen op for hver ret med `catalog.priceFor(productId, confirmedGuestType, now)`.
  4. `PaymentService.start(tx, …)` indsætter `payments` (`pending`, låst beløb og gæstetype,
     `purpose = 'takeaway'`).
  5. Indsæt `takeaway_orders` (`fulfilment_status = NULL`) og `takeaway_order_lines` med låst
     stykpris.
  6. `COMMIT`. En udskudt constraint-trigger tjekker ved commit, at summen af linjerne er lig med
     `payments.amount_ore`.
  7. Efter commit kalder takeaway `PaymentService.openCheckout(paymentId)`, som kalder gatewayen
     (`createPayment`). Svarer den ikke inden for
     8 s, er betalingen `pending`, og API'et svarer 504. Afstemningsjobbet afgør den (F1-R5).

  **T-bekræft** (`PaymentService.verify`, fase 1 F1-R4):
  1. `SELECT … FROM payments WHERE id = $1 FOR UPDATE`. Er den afgjort, returneres status.
  2. Gatewayen: `getPayment`, tjek af reference og beløb, `charge` med `Idempotency-Key =
     payments.id`.
  3. `INSERT INTO payment_confirmations` og `UPDATE payments SET status = 'confirmed'`.
  4. Takeaways `onConfirmed(tx, payment)`:
     - tæller ordrenummeret op (R4)
     - `UPDATE takeaway_orders SET fulfilment_status = 'paid', order_number = $n WHERE
       payment_id = $1 AND fulfilment_status IS NULL`. Opdateres der ikke præcis én række,
       kastes en fejl.
     - indsætter en hændelse i `takeaway_status_changes` (`NULL → paid`, `actor = system`)
  5. `COMMIT`. En fejl i trin 3 eller 4 ruller alt tilbage, også ordrenummeret, og betalingen er
     stadig `pending`. Næste `verify()` prøver igen.

  Så findes der aldrig en betalt bestilling uden en bekræftet betaling eller omvendt (FR-014).
- **Rationale**: Gatewaykald ligger uden for T-opret, så en langsom Nets ikke holder låse i
  databasen. T-bekræft ligger i kernen og kalder handleren inde i transaktionen, sådan som fase 1
  har bygget og testet det (fase 1 T029: "Fejl under bekræftelsen ruller alt tilbage").
- **Alternatives considered**: At oprette bestillingen først, når betalingen er bekræftet. Så
  kan gæstens valg (retter, tidspunkt og låst pris) ikke gemmes uden et ekstra mellemlager, og
  spec'en kræver, at beløbet låses ved oprettelsen (FR-010). To-faset commit med Nets findes
  ikke; idempotens hos Nets (R3) er løsningen.

## R3. Idempotens ved gentagne og samtidige bekræftelser (C2, C11, FR-013, FR-015)

- **Decision**: Idempotens sikres i flere lag, og hvert lag håndhæves af databasen eller Nets og
  ikke af klienten:

  | Lag | Mekanisme | Hvad det forhindrer |
  |---|---|---|
  | Ny bestilling | Headeren `Idempotency-Key` (uuid fra appen) og `UNIQUE (user_id, idempotency_key)` på `payments` (fase 1). Samme nøgle giver 200 med den samme bestilling | Dobbelttryk og genforsøg efter netværksfejl |
  | Anden afventende bestilling | En anden nøgle, mens gæsten har en afventende takeaway-betaling, giver 409 `PAYMENT_PENDING` med `pendingOrderId` | To betalinger til samme kurv |
  | `verify()` | `FOR UPDATE` på betalingen; en afgjort betaling returneres uændret (fase 1) | Samtidige kald fra retur-side, webhook, statusopslag og job |
  | Nets | `charge` med `Idempotency-Key = payments.id` | At gæsten trækkes to gange |
  | Bekræftelse | `payment_confirmations.payment_id` er PK (fase 1) | To bekræftelser |
  | Bestilling | `takeaway_orders.payment_id` er `UNIQUE`, og `onConfirmed` opdaterer kun, når `fulfilment_status IS NULL`, og kræver præcis én række | Mere end én betalt bestilling pr. betaling |
  | Ordrenummer | Tælleren opdateres inde i T-bekræft og rulles tilbage med den | Spring eller dubletter i ordrenumre |
  | Personalets tryk | Betingede `UPDATE … WHERE fulfilment_status IN (…)` og `FOR UPDATE` ved fortryd | Dobbelt udlevering |
  | "Ikke afhentet"-job | `pg_try_advisory_lock` og betinget `UPDATE` | To kørsler på samme tid |

- **Rationale**: Det er de samme greb som for frokost (F1-R4), plus ét lag for bestillingen.
  Testen "10 samtidige `verify` + webhook + job" fra fase 1 gentages for takeaway og tjekker også,
  at der er præcis én betalt bestilling og ét ordrenummer.
- **Alternatives considered**: En lås i applikationen (mutex). Den virker ikke på tværs af
  processer og overlever ikke en genstart.

## R4. Ordrenummer "T-042" (FR-016, FR-018)

- **Decision**: Ordrenummeret tildeles i `onConfirmed` (T-bekræft) fra tabellen
  `takeaway_order_counters (sales_point_id, pickup_date, last_number)` med
  `INSERT … ON CONFLICT (sales_point_id, pickup_date) DO UPDATE SET last_number =
  takeaway_order_counters.last_number + 1 RETURNING last_number`. `UNIQUE (sales_point_id,
  pickup_date, order_number)` på `takeaway_orders` er den sidste sikring. Nummeret vises som `T-`
  og tre cifre. Før betalingen er bekræftet, har bestillingen intet nummer.
- **Rationale**: Kun betalte bestillinger får et nummer, så køkkenets numre er fortløbende og
  korte nok til at blive sagt højt (FR-016). Rækkelåsen i tælleren gør tildelingen sikker ved
  samtidige bekræftelser, og den rulles tilbage med transaktionen.
- **Alternatives considered**: En `SEQUENCE` pr. dag. Den kan ikke rulles tilbage og giver huller.
  `max(order_number) + 1`. Det giver dubletter ved samtidige bekræftelser. At tildele nummeret ved
  oprettelsen. Så får afviste bestillinger numre, og køkkenet ser huller.

## R5. Afhentningstider, frist, horisont og tidszoner (C5, FR-005, FR-006, FR-029, SC-009)

- **Decision**:
  - Afhentningsopsætningen gemmes pr. salgssted som dansk klokkeslæt (`time`): `window_start`,
    `window_end`, `slot_minutes` (15), `order_cutoff` (14.00) og `horizon_days` (5). Ugedage og
    lukkedage står i egne tabeller (data-model.md).
  - `takeaway/slots.js` laver tidspunkterne for en dansk dato: fra `window_start` i skridt på
    `slot_minutes` til før `window_end` (testdata 15.00–16.45, 8 tidspunkter). Hvert tidspunkt
    omregnes til UTC med en ny funktion `danishLocalToUtc(date, time)` i `lib/time.js`, som
    bruger `Intl.DateTimeFormat` med `Europe/Copenhagen`. Der kommer ingen ny afhængighed.
  - En dag kan vælges, når den er en åben ugedag, ikke en lukkedag og ligger blandt de næste
    `horizon_days` åbne dage (i dag medregnet). Et tidspunkt kan vælges, når `now <
    danishLocalToUtc(dato, order_cutoff)` og `now < tidspunktet`.
  - Klienten sender `pickupAt` i UTC fra listen. Serveren laver listen igen og afviser alt, der
    ikke står i den, med 422 `SLOT_UNAVAILABLE` (FR-006, SC-008).
  - `takeaway_orders.pickup_date` er en genereret kolonne: `(pickup_at AT TIME ZONE
    'Europe/Copenhagen')::date`.
- **Rationale**: UTC i databasen og dansk tid ved visning kræves af C5. Klokkeslæt i
  opsætningen er dansk, fordi admin tænker i "kl. 15.00". Omregningen sker for hver dato, så
  skiftet til vintertid 25/10-2026 giver 14.00 UTC den 23/10 og 15.00 UTC den 26/10 for kl. 16.00
  (SC-009). Når serveren selv laver listen, kan klienten ikke sende et tidspunkt efter fristen.
- **Alternatives considered**: Luxon eller date-fns-tz. De virker, men `Intl` er nok til én
  tidszone, og fase 1's `lib/time.js` bruger allerede `Intl`. At gemme tidspunkterne i UTC i
  opsætningen. Så flytter de sig en time ved skiftet til vintertid.

## R6. Status, fortryd og "Ikke afhentet" (FR-017, FR-022, FR-023, GAP G4)

- **Decision**:
  - `takeaway_orders.fulfilment_status` er `NULL` (betalingen er ikke bekræftet), `paid`, `ready`,
    `collected` eller `not_collected`. Den status, gæsten ser, udledes:

    | `payments.status` | `fulfilment_status` | Status i API'et | Dansk |
    |---|---|---|---|
    | `pending` | NULL | `awaiting_payment` | Afventer betaling |
    | `declined`, `cancelled`, `expired` | NULL | `failed` | Ikke gennemført |
    | `confirmed` | `paid` / `ready` / `collected` / `not_collected` | samme | Betalt / Klar til afhentning / Udleveret / Ikke afhentet |

  - Personalets overgange (FR-022):
    - **Klar**: `paid → ready`. Et tryk på en bestilling, der allerede er klar, ændrer intet
      (200).
    - **Udleveret**: `paid | ready → collected`, kun når afhentningsdagen er i dag (dansk dato).
      `UPDATE … WHERE id = $1 AND fulfilment_status IN ('paid','ready') AND pickup_date =
      $today`. Opdateres 0 rækker, svares 409 `ALREADY_COLLECTED` ("Allerede udleveret") eller
      `PICKUP_DAY_OVER`.
    - **Fortryd**: Den seneste aktive hændelse fra personalet i `takeaway_status_changes`
      vendes om, hvis afhentningsdagen er i dag. Bestillingen låses med `FOR UPDATE`.
      Hændelsen får `undone_at`, og bestillingen får sin tidligere status. En fortrudt
      udlevering har derefter intet udleveringstidspunkt. Fortryd kan gentages, indtil der ikke
      er flere aktive hændelser fra personalet (409 `NOTHING_TO_UNDO`). Systemets `paid` og
      `not_collected` kan ikke fortrydes.
    - "Seneste markering" gælder bestillingen og ikke den enkelte personalekonto. Køkkenet deler
      ofte én tablet, og hændelsen gemmer, hvem der trykkede.
  - **"Ikke afhentet"-jobbet** (`takeaway/not-collected-job.js`) kører hvert 5. minut i
    API-processen med `pg_try_advisory_lock`: `UPDATE takeaway_orders SET fulfilment_status =
    'not_collected' WHERE fulfilment_status IN ('paid','ready') AND pickup_date < $today` og en
    hændelse pr. bestilling. Udleveringen afvises allerede fra kl. 00.00, også hvis jobbet endnu
    ikke har kørt, fordi `collect` tjekker `pickup_date = $today`.
- **Rationale**: Status står kun ét sted: betalingens status i `payments` og udleveringen i
  `takeaway_orders`. Hændelsestabellen giver historikken til fortryd og udleveringstidspunktet til
  Tableau (G4). Reglen om dansk dato følger fase 1's betalingsskærm (001 FR-021).
- **Alternatives considered**: En kolonne `status` med alle seks værdier i `takeaway_orders`. Så
  skal takeaway have en handler for afvist, annulleret og udløbet i kernen, og to statusfelter kan
  komme ud af trit. `previous_status` på bestillingen. Den kan kun fortryde ét skridt og har ingen
  historik.

## R7. Køkkenets oversigt opdateres hvert 10. sekund (FR-021, SC-003)

- **Decision**: Oversigten henter `GET /api/staff/takeaway/overview?hubId=&date=` hvert 10.
  sekund, mens skærmen er synlig, og med det samme efter hvert tryk. Svaret indeholder både
  bestillinger og produktionsliste, så tabletten laver ét kald. Feltet `refreshSeconds = 10`
  styrer intervallet. Svaret har `Cache-Control: no-store`.
- **Rationale**: 10 s giver god margin til kravet på 30 s. Ca. 23 bestillinger pr. dag (KD-TA)
  giver små svar. Polling virker bag nginx og på iPad uden ekstra opsætning.
- **Alternatives considered**: Server-Sent Events eller WebSocket. De giver hurtigere visning,
  men kræver opsætning i nginx og håndtering af afbrudte forbindelser, og kravet er 30 s.

## R8. Roller og adgang (C7, FR-032)

- **Decision**:
  - `/api/takeaway/*`: `requireRole('guest')` som frokost. Andre gæsters bestillinger giver 404.
  - `/api/staff/takeaway/*`: `requireRole('staff')`. Personalet ser alle HUB'er og vælger selv
    HUB og dag (spec, Assumptions). Der kommer ingen kobling mellem personale og salgssted.
  - `/api/admin/takeaway/*` og fase 1's `/api/admin/products` og `/api/admin/prices`:
    `requireRole('admin')`.
  - Uden token: 401 `UNAUTHENTICATED`. Forkert rolle: 403 `FORBIDDEN`. Admin har ikke adgang til
    personalets endpoints (403), og personale har ikke adgang til admin (403), så rollerne holdes
    adskilt som i fase 1.
  - Personalet ser gæstens navn, men ikke mail eller gæstetype.
- **Rationale**: Det er fase 1's middleware (T017) uden nye begreber. Rollerne svarer til FR-032.
  Gæstens navn er nok til at finde posen (FR-018).
- **Alternatives considered**: At admin også kan alt, personalet kan. Det gør 403-testene mindre
  klare, og spec'en giver admin ansvaret for stamdata.

## R9. Import af takeaway fra kassedataene (C5, C6, FR-031, SC-007)

- **Decision**:
  - Hvert PLU, der optræder i arket *PLU rapport Take Away Specialities*, klassificeres som
    `pos_items.sales_type = 'takeaway'`. `pos_items.pickup_hub_id` udledes af varenavnet med
    mønsteret `HUB[1-3]`, ellers er den NULL og vises som "Ukendt".
  - Salgstallene tages fra *PLU rapport Total*, som fase 1 allerede importerer. Kun et takeaway-PLU,
    der **ikke** står i *PLU rapport Total*, indsættes fra takeaway-arket. `UNIQUE (import_run_id,
    plu_code)` gør, at et PLU aldrig tælles to gange.
  - Arket *Take Away Varegruppe rapport* bruges kun til afstemning: summen for september skal være
    1.128 stk. og 4.510.000 øre (SC-007).
  - Den nye læser ligger i `adapters/pos/TakeawaySheetsReader.js`. `XlsxExportAdapter` kalder den,
    når arkene findes (kun i `HUB2 Kantinen`-filerne). Filer uden arkene importeres som i fase 1.
  - Første task i fase 2's import er at åbne én HUB2-fil og notere, om takeaway står i *PLU rapport
    Total* (spec, Assumptions).
- **Rationale**: Begge tilfælde giver de rigtige tal uden at tælle dobbelt. Frokost er kun PLU 378
  og 381, så takeaway kan aldrig tælles som frokost (SC-007: 25.458 frokoster er uændret).
- **Alternatives considered**: At læse takeaway-arket som en separat kilde ved siden af *PLU
  rapport Total*. Det tæller dobbelt, hvis takeaway står begge steder. At hardkode PLU-numre i
  seed. Numrene kendes ikke, før filerne er åbnet.

## R10. Takeaway i datagrundlaget til Tableau (C5, C6, FR-028, FR-030)

- **Decision**: Migrationen `007_takeaway_reporting.js` erstatter `reporting.v_sales` med samme
  kolonner i samme rækkefølge og to nye kolonner til sidst:
  - Frokostgrenen beholder fase 1's filter på `purpose = 'lunch'` (K3).
  - En ny gren giver én række pr. linje i en betalt takeaway-bestilling: `sales_type =
    'Takeaway'`, `quantity` og linjens beløb.
  - Nye kolonner: `pickup_hub` (afhentnings-HUB; for historiske data fra `pos_items.pickup_hub_id`,
    ellers "Ukendt") og `fulfilment_status` (Betalt, Klar til afhentning, Udleveret, Ikke afhentet;
    NULL for frokost og historiske data).
  - Nyt view `reporting.v_takeaway_orders` med én række pr. bestilling i alle statusser: HUB,
    salgssted, gæstetype, metode, kanal, beløb, `ordered_at_local`, `pickup_at_local`,
    `collected_at_local`, status (dansk), `source` og `is_test`.

  `tableau_reader` får `SELECT` på det nye view.
- **Rationale**: FR-030 kræver takeaway i samme udtræk som frokost og et skel mellem udleverede og
  ikke afhentede bestillinger. `CREATE OR REPLACE VIEW` må tilføje kolonner til sidst, så
  dashboardets visning a–d virker uændret.
- **Alternatives considered**: Kun et separat takeaway-view. Det kræver, at Tableau samler to
  kilder i hånden. En række pr. bestilling i `v_sales`. Den kan ikke vise antal pr. ret.

## R11. Betalingsmetoder for takeaway (C7, FR-002)

- **Decision**: De samme som for frokost (fase 1 plan, "Betalingsmetoder i Nets testmiljø"):

  | Metode | Testes i Nets testmiljø | Simuleres | Udskudt |
  |---|---|---|---|
  | Kort | Ja: Nets' indlejrede formular med testkort fra panelet | `FakeNetsGateway` i tests og k6 | – |
  | MobilePay | Kun hvis testaftalen har det (`MOBILEPAY_MODE=nets`) | Standard: `SimulatedWalletGateway`, vist som "Simuleret" | Ægte MobilePay-appflow |
  | Apple Pay | Nej | Altid `SimulatedWalletGateway`, vist som "Simuleret" | Ægte Apple Pay |

  Kortsiden for takeaway er en ny side (`(guest)/takeaway/card/[orderId].tsx`), der bruger fase 1's
  komponenter. Den simulerede skærm `(guest)/simulated/[id].tsx` genbruges uændret og går til
  `returnUrl` (K1, K2).
- **Rationale**: FR-002 kræver samme betaling som frokost. Simuleringen er tilladt efter
  præciseringen af princip 2 og 7 (afventer vedtagelse af 2.0.0).
- **Alternatives considered**: Kun kort for takeaway. Det strider mod FR-002.

## R12. Belastningstest (C4, FR-035, SC-005)

- **Decision**: `load/k6/takeaway.js` med `constant-arrival-rate` på 30 bestillinger pr. minut i 5
  minutter efter 1 minuts opvarmning (over kravet på 22):
  - Gæst: menu → afhentning → opret bestilling → verify → 3 statusopslag (`GET
    /api/takeaway/orders/{id}`, tag `name:takeaway_status`).
  - Personale: 3 virtuelle tablets henter oversigten hvert 10. sekund (tag `name:staff_overview`).
  - Tærskler: `http_req_duration{name:takeaway_status}: p(95)<2000`,
    `http_req_duration{name:staff_overview}: p(95)<2000` og `http_req_failed: rate<0.01`.
  - API'et kører med `CARD_GATEWAY=fake`. Seed opretter k6-brugere, når `SEED_LOAD_USERS=true`
    (fase 1).
- **Rationale**: Samme metode som F1-R11, så rapporterne kan sammenlignes. 30 pr. minut er langt
  over takeaways ca. 23 bestillinger pr. dag, men kravet i SC-005 er fælles for opslag af
  bestillinger.
- **Alternatives considered**: At køre frokost og takeaway samtidig. Det kan tilføjes som et
  ekstra scenarie, men er ikke krævet.

## R13. Trin i appen (C4, FR-008, SC-001)

- **Decision**: Skærmene er:
  1. **Forsiden** (fase 1) får kortet "Takeaway – bestil aftensmad". Ét tryk åbner menuen.
  2. **Takeaway-menu**: retter og antal. Øverst står den forvalgte afhentning, fx "HUB2 Kantinen ·
     i dag · 15.00", med knappen "Skift", som åbner et ark på samme skærm med salgssted, dag og
     tidspunkt.
  3. **Betal**: overblik, afhentning, metode, samlet pris og "Betal".
  4. **Betaling**: Nets' kortformular eller den simulerede skærm.

  Ordrebekræftelsen vises automatisk bagefter. Selv når forsiden tælles med, er det 4 skærme.
- **Rationale**: Spec'en nævnte først 4 trin med afhentningen som et selvstændigt trin. Forsiden er en
  skærm, og fase 1 tæller den som trin 1. Når afhentningen står på menuen, holder takeaway sig
  under 4 trin, også med den strengeste tælling. Spec'ens rækkefølge (retter, afhentning, metode,
  betaling) er den samme.
- **Alternatives considered**: En egen skærm til afhentning. Det giver 5 skærme med forsiden.
  Takeaway som startskærm. Det ændrer fase 1's forside.
- **Opfølgning**: FR-008 er rettet efter `/speckit-analyze` (2026-12-09) og tæller nu de samme 4
  skærme med forsiden som trin 1.

## R14. Validering af kurven og rækkefølgen ved udsolgt (C5, C7, FR-004, FR-007, FR-010)

- **Decision**:
  - Skemaet er strikt (zod `strict()`): `salesPointId`, `pickupAt`, `method` og `lines[{ productId,
    quantity }]`. `price`, `amountOre`, `guestType`, `unitPriceOre` og andre felter giver 400
    `VALIDATION_ERROR`.
  - Hver ret må kun stå én gang. `quantity` er 1–20, og hele bestillingen højst 20 stk.
  - I T-opret tjekkes hver ret: `products.active`, `kind = 'takeaway'`, en række i
    `takeaway_offerings` for salgsstedet og ingen række i `takeaway_sold_out` for salgssted, ret
    og dag. En fejl giver 422 `ITEM_UNAVAILABLE` med de berørte retter i `details`, og der
    oprettes ingen betaling.
  - Markeres en ret udsolgt, mens en betaling afventer, påvirker det ikke bestillingen. Den blev
    oprettet før markeringen (spec, Edge Cases).
- **Rationale**: Serveren afgør alt (C5, C7). 422 skiller "valget er ikke længere muligt" fra
  "ugyldigt input" (400), så appen kan vise den rette danske besked.
- **Alternatives considered**: 409 for udsolgt. Det bruges allerede til konflikter om betalingens
  tilstand.
