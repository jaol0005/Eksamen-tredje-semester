# Research: Fase 1 – Frokostbetaling

**Date**: 2026-12-09 | **Plan**: [plan.md](./memory/plan.md) | **Spec**: [spec.md](./memory/spec.md)

Hver beslutning har formen Decision / Rationale / Alternatives considered. FR- og SC-numrene
henviser til spec'en fra 2026-12-09 (efter `/speckit-clarify`). Fase 2's
[research.md](./research.md) (2026-12-09) bygger på R1–R5 her.

## R1. Betalingsintegration: Nexi Checkout (tidl. Nets Easy) i testmiljøet

- **Decision**: Nexi Checkout Payment API v1 mod testmiljøet `https://test.api.dibspayment.eu`
  med **indlejret checkout** (`checkout.integrationType = EmbeddedCheckout`). Nets' kortformular
  vises i en iframe på appens betalingsside (`/pay/{purchaseId}`), så appen kan vise et
  testmiljø-banner over formularen og Nets' testkort under den (R15). Den hostede side
  (`HostedPaymentPage`) er reserve, og `CARD_CHECKOUT_MODE=hosted` skifter til den.
  - `POST /v1/payments` opretter betalingen med `order.amount` i øre, `order.currency = DKK`,
    `order.reference = payments.id`, `checkout.url` (betalingssidens adresse),
    `checkout.termsUrl` og `notifications.webHooks` (med en `authorization`-værdi, vi selv
    vælger). Svaret har `paymentId`. Ved hostet side bruges `checkout.returnUrl`, og svaret har
    `hostedPaymentPageUrl`.
  - Frontenden indlæser Nets' `checkout.js` fra testmiljøet og starter formularen med `paymentId`
    og `NETS_CHECKOUT_KEY` (en offentlig nøgle, som Nets kræver i browseren). Hændelsen
    `payment-completed` får appen til at kalde `verify`. Den bekræfter ikke selv noget (C2).
  - `GET /v1/payments/{paymentId}` giver status via `summary.reservedAmount`,
    `summary.chargedAmount` og `summary.cancelledAmount` og referencen i `orderDetails.reference`.
  - `POST /v1/payments/{paymentId}/charges` trækker beløbet. Kaldet sendes med
    `Idempotency-Key = payments.id`, så et genforsøg ikke trækker to gange.
  - `POST /v1/payments/{paymentId}/cancels` annullerer en reservation, der ikke skal bruges.
  - Webhooket er kun et signal. Status hentes altid med `GET` (C2, FR-011).
- **Rationale**: Constitution kræver Nets testmiljø bag et adapter-interface (C8). Kortfelterne
  ligger i Nets' iframe, så kortdata aldrig når vores app eller server (C7, FR-015). Den
  indlejrede formular gør det muligt at vise testkortene på samme skærm som felterne (FR-017a).
- **Alternatives considered**:
  - Kun hostet side: testkortene kan kun vises, før gæsten sendes videre til Nets.
  - Egen kortformular med automatisk udfyldning: appen ville håndtere kortdata (C7), og
    betalingen ville ikke være verificeret hos Nets (C2). Gruppen fravalgte den 2026-12-09.
  - At stole på webhookets indhold eller på klientens "betaling gennemført": opfylder ikke C2.
- **Skal tjekkes ved første integration** (task i fase 1):
  - feltnavne, og om `termsUrl` er påkrævet
  - om `checkout.url` skal være HTTPS og matche betalingssidens adresse præcist (det påvirker
    tunnelen til iPhone)
  - om `checkout.js` virker i Safari på iPhone

  Virker den indlejrede formular ikke, bruges den hostede side, og testkortene vises på
  appens betalingsside, før gæsten sendes til Nets. Kilde: [Nexi Checkout, Test environment](https://developer.nexigroup.com/nexi-checkout/en-EU/docs/test-environment/),
  læst 2026-12-09.
- **Resultat af første integration (T058, 2026-12-09)**, kørt mod
  `https://test.api.dibspayment.eu` med gruppens testnøgler:
  - Nøglerne bruges, som portalen viser dem (32 tegn, uden præfikset `test-secret-key-`).
  - `POST /v1/payments` accepterer feltnavnene i `NetsGateway` (`order.items`, `amount`,
    `currency`, `reference`, `checkout.integrationType`, `url`, `termsUrl`, `charge: false`).
    `GET /v1/payments/{id}` giver `orderDetails.reference` = `payments.id` og
    `orderDetails.amount` = 6190.
  - **`termsUrl` er påkrævet**: uden den svarer Nets 400 "Checkout termsUrl cannot be empty".
  - **`checkout.url` behøver ikke være HTTPS** ved oprettelsen: `http://localhost:8080`, en
    LAN-IP og en HTTPS-adresse accepteres alle. Om formularen også vises, når siden ikke ligger på
    præcis `checkout.url`, kan kun ses i browseren (se nedenfor).
  - **Webhooks kræver HTTPS**: en `http`-adresse giver 400 "Field is not accepted as a valid URL".
    `NetsGateway` sender derfor kun webhooks, når `PUBLIC_WEB_URL` er HTTPS; ellers afgør
    afstemningsjobbet betalingen (R5).
  - Den hostede side (`HostedPaymentPage`) virker og giver `hostedPaymentPageUrl`.
  - `checkout.js` kan hentes fra `https://test.checkout.dibspayment.eu/v1/checkout.js?v=1`.
  - **Browsertest på computeren (2026-12-09, gruppen)**: den indlejrede formular vises på
    `http://localhost:8080`, og betaling med godkendt og afvist testkort samt annullering virker.
    `CARD_CHECKOUT_MODE=embedded` bevares. **Mangler**: Safari på iPhone gennem HTTPS-tunnelen
    (T099).
  - **Efter browsertest 2026-12-09**: Nets' indlejrede formular viste en ekspresknap med Nets'
    rigtige Apple Pay og bad om mail, telefon, navn og adresse. Rettet i `NetsGateway`:
    - `paymentMethodsConfiguration` øverst i body'en med kun den valgte metode
      (`[{ "name": "Card", "enabled": true }]`). Ifølge API-referencen er alle andre metoder slået
      fra, når listen nævner én ("this value will be considered false for any other payment method
      that the parent array doesn't cover"). Det kræver intet i portalen.
    - `checkout.merchantHandlesConsumerData: true` uden `consumer` ("It is possible to exclude all
      consumer and company information from the payment … when it is set to true").
    - Begge accepteres af testmiljøet (201). Kilde: [Create payment](https://developer.nexigroup.com/nexi-checkout/en-EU/api/payment-v1/)
      og [Apple Pay](https://developer.nexigroup.com/nexi-checkout/en-EU/docs/apple-pay/), læst
      2026-12-09. At knappen og felterne er væk, ses i browseren.
  - **MobilePay**: Nets skriver, at MobilePay skal slås til på test-merchant-id'et af Nets
    ("Contact us to activate Mobilepay on your test Merchant ID"). Indtil gruppen har fået svar,
    er `MOBILEPAY_MODE=simulated`.

## R2. Kort, MobilePay og Apple Pay (C7, FR-009, FR-017, FR-017a)

Nexi Checkouts dokumentation af testmiljøet nævner kun testkøb med kort og faktura. MobilePay i
testmiljøet er ikke beskrevet ([Test environment](https://developer.nexigroup.com/nexi-checkout/en-EU/docs/test-environment/)).
Vipps MobilePay har sit eget testmiljø med testapps og genererede telefonnumre, men det er en
anden integration end Nexi Checkout ([Vipps MobilePay, Test environment](https://developer.vippsmobilepay.com/docs/knowledge-base/test-environment/)).

| Metode | Testes i Nets testmiljø | Simuleres | Udskudt | Gæsten udfylder (FR-017a) |
|---|---|---|---|---|
| Kort | Ja. Nets' testkort, også et kort, der afvises. Demoens hovedflow | Kun i de automatiske tests (`FakeNetsGateway`) | – | Kortnummer, udløbsdato og CVC i Nets' indlejrede formular. Testkortene kopieres fra panelet under formularen (R15) |
| MobilePay | Kun hvis gruppens testaftale har MobilePay slået til (`MOBILEPAY_MODE=nets`). Gruppen spørger Nets' support | Standard (`MOBILEPAY_MODE=simulated`): `SimulatedWalletGateway` med en simuleret MobilePay-skærm | Ægte MobilePay-appflow, hvis testaftalen ikke har det | Mobilnummer på 8 cifre (eller "Brug testnummer"), "Send" og derefter "Swipe for at betale". Nummeret valideres på serveren og bliver hverken gemt eller logget |
| Apple Pay | Nej. Kræver et offentligt HTTPS-domæne og domæneverificering hos Apple | Altid: `SimulatedWalletGateway` med et simuleret betalingsark | Ægte Apple Pay | To tryk på arket, eller Face ID/Touch ID via WebAuthn (R15). Ingen kortdata |

- **Decision**: Som tabellen. En simuleret betaling får `payments.channel = 'simulated'`, og
  appen og Tableau viser "Simuleret". Den går gennem det samme `PaymentGateway`-interface og de
  samme statusregler (FR-011–FR-014), men får aldrig `channel = 'nets_test'`.
- **Rationale**: Kort viser en ægte verificering hos Nets (C2). Simuleringen gør det muligt at
  vise alle tre metoder på iPhone, og markeringen forhindrer, at en simuleret betaling ligner en,
  der er verificeret hos Nets.
- **Alternatives considered**: At gennemføre wallets med et testkort på Nets' side (planen fra
  7/12) blander metode og kanal og opfylder ikke FR-017a. At udskyde Apple Pay helt blev
  fravalgt af gruppen i clarify (2026-12-09).

## R3. Adapter-interfaces (C8)

- **Decision**: `PaymentGateway` med metoderne `createPayment({paymentId, amountOre, method,
  returnUrl})`, `getPayment(gatewayPaymentId)` (giver `reservedOre`, `chargedOre`,
  `cancelledOre`, `reference` og `outcome`), `charge(gatewayPaymentId, amountOre,
  idempotencyKey)` og `cancel(gatewayPaymentId)`. Implementeringer:
  - `NetsGateway` (HTTP mod Nexi Checkout med timeout)
  - `SimulatedWalletGateway` (MobilePay og Apple Pay, gemmer sin tilstand i
    `simulated_gateway_payments`)
  - `FakeNetsGateway` (kun i tests; kan styres til at afvise, annullere, svare langsomt eller
    sende samme bekræftelse flere gange)

  En `GatewayRouter` vælger gateway ud fra metoden og miljøvariablerne `CARD_GATEWAY`
  (`nets`/`fake`) og `MOBILEPAY_MODE` (`nets`/`simulated`).

  `PaymentService` får betalingssidens adresse, retur-adressen og teksten til Nets fra formålets
  handler (`checkoutInfo(paymentId)`), så `payments` ikke kender frokostens sider. Handlerens
  `recordId` står som `purchaseId` i `Checkout` og `SimulatedCheckout` (plan2.md, K1 og K2).

  `PosImportAdapter` med `parse(fileBuffer, fileName)` → et normaliseret `PosImportBatch`
  (salgssted, måned, månedssalg pr. PLU, dagssalg pr. PLU og transaktioner pr. kvarter).
  Implementering: `XlsxExportAdapter`. En senere live-integration kan levere den samme batch.
- **Rationale**: Forretningslogikken (`PaymentService`, `ImportService`) kender kun interfacet,
  og testene viser det ved at bruge `FakeNetsGateway` (C8, C11).
- **Alternatives considered**: At kalde Nets direkte fra `lunch`-modulet. Det ville binde fase 2
  og fase 3 til Nets.

## R4. Verificering og præcis én bekræftelse (C2, FR-011, FR-013)

- **Decision**: `PaymentService.verify(paymentId, via)` kører i én databasetransaktion:
  1. `SELECT … FROM payments WHERE id = $1 FOR UPDATE`. Er status allerede afgjort, returneres
     den uændret.
  2. `gateway.getPayment()`. Reference og beløb skal stemme med `payments`. Ellers sættes
     `declined` med `status_reason = 'amount_mismatch'`, reservationen annulleres, og der logges
     en kritisk fejl.
  3. Er beløbet reserveret, men ikke trukket, kaldes `charge()` med `Idempotency-Key =
     payments.id`.
  4. Når hele beløbet er trukket, indsættes en række i `payment_confirmations` (PK =
     `payment_id`), status sættes til `confirmed`, og formålets `onConfirmed`-handler kaldes
     (frokost: ingen ekstra data; takeaway i fase 2: bestillingen bliver betalt).

  Kald, der kan udløse `verify()`: tilbagevenden fra betalingssiden, webhooket, gæstens
  statusopslag efter tilbagevenden og afstemningsjobbet (R5). Rækkelåsen og primærnøglen på
  `payment_confirmations` gør, at gentagne og samtidige kald giver præcis én bekræftelse.
- **Nyt køb**: `POST /api/lunch/purchases` kræver headeren `Idempotency-Key` (et uuid, som appen
  laver, når gæsten trykker "Betal"). `UNIQUE (user_id, idempotency_key)` gør, at et dobbelttryk
  eller et genforsøg efter et netværksfejl returnerer den samme betaling. Har gæsten allerede en
  afventende frokostbetaling med en anden nøgle, svarer API'et 409 `PAYMENT_PENDING` med købets
  id, så appen kan tilbyde "Fortsæt betalingen" eller "Annullér" (FR-014). Reglen gælder pr.
  formål, så takeaway (fase 2) og frokost ikke blokerer hinanden (plan2.md K4).
- **Rationale**: Databasen håndhæver reglen. Det kræver ikke, at klienten eller Nets opfører sig
  pænt.
- **Alternatives considered**: At bruge et "seneste afventende køb inden for 15 minutter" som
  nøgle (planen fra 7/12). Det er sværere at teste og kan ramme et bevidst køb af frokost nummer
  to.

## R5. Timeouts, afventende betalinger og udløb (C10, FR-014)

- **Decision**:
  - HTTP-timeout mod Nets: 8 sekunder (`NETS_TIMEOUT_MS`). Ved timeout forbliver betalingen
    `pending`, og API'et svarer 504 med en dansk besked.
  - Database: `connectionTimeoutMillis` 3 s, `statement_timeout` 5 s og `lock_timeout` 2 s.
    Ved timeout rulles transaktionen tilbage, og API'et svarer 503. Der opstår aldrig en
    bekræftelse uden en gemt række i `payment_confirmations`.
  - Afstemningsjob i API-processen hvert 30. sekund (med `pg_try_advisory_lock`, så kun én
    proces kører det): betalinger, der har været `pending` i over 20 sekunder, verificeres igen.
    Betalinger, der har været `pending` i over 15 minutter (`PENDING_EXPIRY_MINUTES`), annulleres
    hos gatewayen og sættes til `expired`. Viser gatewayen, at beløbet allerede er trukket,
    bekræftes betalingen i stedet.
  - Gæsten kan annullere en afventende betaling (`POST /api/lunch/purchases/{id}/cancel`).
- **Rationale**: Svartiden ligger klart under en frokostkø's tålmodighed, og jobbet sikrer, at en
  betaling altid bliver afgjort, også når gæsten lukker appen eller mister login (spec, Edge
  Cases). Da vi selv trækker beløbet efter verificeringen, bliver en udløbet betaling aldrig
  trukket.
- **Alternatives considered**: Kun webhooks. De kræver en offentlig HTTPS-adresse, som ikke altid
  findes under udvikling.

## R6. Dagens visuelle udtryk (C3, FR-019, SC-006)

- **Decision**: `lib/daily-theme.js` regner på den danske dato (`Europe/Copenhagen`):
  - **Farve**: Datoerne deles i blokke på 7 dage regnet fra 2026-01-05 (en mandag). For hver
    blok giver `HMAC-SHA256(DAILY_THEME_SECRET, 'colors:' + blokstart)` en permutation af de 7
    farver, og dag *i* i blokken får farve nummer *i* i permutationen. Er blokkens første farve
    den samme som den forrige bloks sidste, byttes blokkens første og anden farve. Så har to dage
    i træk aldrig samme farve, uden at reglen afhænger af alle tidligere dage.
  - **Symbol**: `HMAC-SHA256(DAILY_THEME_SECRET, 'symbol:' + dato) mod 12`.
  - **Paletten** er 7 farver med kontrast mindst 4.5:1 mod hvid tekst. **Symbolerne** er 12
    simple former (fx stjerne, blad, bølge, hjerte), der kan skelnes uden farvesyn.
  - Skærmen viser ugedag og dato med stor tekst, symbolet stort, et mønster, der bevæger sig
    langsomt, og et ur med sekunder. Berøring giver en synlig ringeffekt (FR-020).
  - Serveren udleverer kun udtrykket i svaret fra `GET /api/lunch/purchases/{id}/receipt` for en
    bekræftet betaling fra i dag (US2 scenarie 4).
- **Rationale**: Farven skifter hver dag, og symbolet gør, at to dage i træk aldrig har samme
  kombination. Uden nøglen kan udtrykket ikke forudsiges. En automatisk test over 60 datoer i træk
  og en test over 3 år viser reglen (SC-006).
- **Alternatives considered**: Ren `HMAC mod 84` kan give samme kombination to dage i træk. Farve
  efter ugedag kan forudsiges. En QR-kode ligger uden for omfanget.

## R7. Arbejdsmail og gæstetype (C7, FR-005, FR-005a, FR-027)

- **Decision**:
  - `PUT /api/me/work-email {workEmail}` gemmer arbejdsmailen som ikke-verificeret, fjerner en
    automatisk bekræftelse (`guest_type_confirmed_by = 'work_email'`) og sender et link.
  - Tokenet er 32 tilfældige bytes, og kun SHA-256-hashen gemmes. Linket udløber efter 24 timer og
    virker kun én gang.
  - `POST /api/me/work-email/verify {token}` sætter `work_email_verified_at`. Et partielt unikt
    indeks på `users(work_email) WHERE work_email_verified_at IS NOT NULL` afviser en arbejdsmail,
    der allerede er verificeret på en anden konto (409).
  - Er domænet registreret for en aktiv lejer, sættes `confirmed_guest_type = 'internal'` og
    `guest_type_confirmed_by = 'work_email'`. Ellers forbliver gæsten ekstern, og admin kan se
    gæsten i listen over gæster, der har angivet intern uden at være bekræftet.
  - Mails sendes gennem en `MailSender`-adapter (SMTP). I udvikling og demo fanges de af Mailpit
    (`mail`-servicen, web-UI på port 8025).
- **Rationale**: Gæsten kan ikke selv gøre sig intern, og en kollegas mail kan ikke give flere
  konti den interne pris. Der står ingen tokens i logs (C7).
- **Alternatives considered**: At skrive linket i loggen strider mod C7. En 6-cifret kode blev
  fravalgt i clarify.

## R8. Pris og gæstetype på serveren (C5, C7, FR-006–FR-008)

- **Decision**: `catalog.priceFor(productId, guestType, at)` finder prisen i `prices` for den
  bekræftede gæstetype, der gælder på tidspunktet. Beløb og gæstetype kopieres til `payments`, når
  betalingen oprettes. Alle request-skemaer er zod `.strict()`, så felterne `price`, `amount`,
  `amountOre` og `guestType` i et køb giver 400 `VALIDATION_ERROR` med en dansk besked. Seed:
  Frokost intern 3.095 øre og ekstern 6.190 øre (`Prisoversigt.xlsx`).
- **Rationale**: Spec US3 scenarie 7 kræver, at købet afvises. Kopien af beløbet gør, at en
  prisændring ikke ændrer en oprettet betaling (FR-008).
- **Alternatives considered**: At ignorere felterne stiltiende er sværere at teste og strider
  mod spec'en.

## R9. Import af kassedata (C5, C6, FR-031, FR-031a)

- **Decision**: `XlsxExportAdapter` (exceljs) læser tre ark pr. fil:
  - *PLU rapport Total*: antal og beløb inkl. moms pr. PLU for måneden
  - *PLU rapport Total (2)*: antal pr. PLU pr. dag
  - *Time rapport*: transaktioner pr. kvarter for måneden

  Salgssted og måned læses af filnavnet (`HUB1 Kantinen 2026-09-01 - 2026-09-30.xlsx`) og slås op
  i `sales_points.pos_name`. Hvert PLU, der optræder, gemmes i `pos_items`. Seed sætter PLU 378 til
  frokost/intern og PLU 381 til frokost/ekstern; ukendte PLU'er er "andet salg". Kvarterer gemmes
  som dansk klokkeslæt (`time`), fordi filerne ikke har tidspunkter for enkelte transaktioner.

  Dubletter forhindres af `UNIQUE(file_sha256)` og `UNIQUE(sales_point_id, period_month)` på
  `import_runs`. En fil importeres i én transaktion: et ukendt salgssted, et manglende ark eller en
  ugyldig værdi afviser hele filen.

  Kommando: `docker compose exec api npm run import -- /data/kassedata` (mappen mountes read-only
  fra `./data/kassedata`, som står i `.gitignore`).
- **Afstemning (SC-008)**: September 2026 skal give 25.458 frokoster (PLU 378 + 381) og
  81.367.550 øre (813.675,50 kr.) på tværs af de fem salgssteder.
- **Rationale**: Matcher filernes struktur fra gruppens analyse (research 2026-12-07, R8). Clarify
  2026-12-09 blev rettet til dette format under planlægningen.
- **Alternatives considered**: CSV pr. transaktionslinje findes ikke i kildedataene. At omforme
  filerne til CSV i hånden er et manuelt trin.

## R10. Tableau får kun læseadgang (C5, C6, FR-032–FR-034)

- **Decision**: Skemaet `reporting` med views (se data-model-fase1.md). Databaserollen
  `tableau_reader` oprettes af et init-script i `db`-containeren med adgangskoden fra
  `TABLEAU_READER_PASSWORD`. Den har `USAGE` og `SELECT` på `reporting`, ingen adgang til `public`
  og `default_transaction_read_only = on`. Tableau Desktop forbinder til `localhost:5432`.
  Reserve: `docker compose exec api npm run export:tableau` skriver views til CSV i `./exports/`.
  Dashboardet gemmes som `tableau/madkastellet.twb`.
- **Rationale**: Ingen manuel bearbejdning, og Tableau kan ikke skrive. En test viser, at
  `INSERT` som `tableau_reader` giver "permission denied".
- **Alternatives considered**: Rapporter i appen ligger uden for omfanget (FR-028).

## R11. Belastningstest med k6 (C4, FR-024, SC-002)

- **Decision**: `load/k6/lunch-status.js` bruger executoren `constant-arrival-rate` med 30 køb
  pr. minut i 5 minutter efter 1 minuts opvarmning. Det er over 2 × 11 transaktioner pr. minut,
  den højeste værdi i kassedataene kl. 11.30–11.44.
  - Hver iteration: login (et token pr. virtuel bruger) → menu → opret køb → verify → 3
    statusopslag (`GET /api/lunch/purchases/{id}`, tag `name:status`) → receipt.
  - Tærskler: `http_req_duration{name:status}: p(95)<2000` og `http_req_failed: rate<0.01`.
  - API'et kører med `CARD_GATEWAY=fake`, så vi måler vores egne kald og ikke Nets.
  - k6 kører som container: `docker compose --profile load run --rm k6`. Resultatet gemmes i
    `load/results/` (`--summary-export`) og vedlægges testrapporten.
- **Rationale**: FR-024 gælder systemets egne kald. Nets' svartid ses i demoforløbet.
- **Alternatives considered**: Belastning mod Nets' testmiljø. Det måler Nets og ikke os.

## R12. Teststrategi (C11)

- **Decision**: Vitest og Supertest mod en separat testdatabase (`madkastellet_test` i samme
  Postgres-container). Hver testfil kører migrationerne på en tom database og bruger
  `FakeNetsGateway`. Tests køres med `docker compose run --rm api npm test` og skal bestå, før der
  merges til main. Se tabellen "Teststrategi" i plan.md.
- **Rationale**: Testene kører uden internet og uden Nets' konto og kan fremkalde timeouts og
  samtidighed.
- **Alternatives considered**: Jest. Vitest er hurtigere og kan køre ESM direkte.

## R13. Login og roller (C7, FR-001, FR-003)

- **Decision**: Adgangskoder hashes med bcrypt (cost 12). Login giver et JWT (HS256,
  `JWT_SECRET`), der gælder i 30 dage og huskes på enheden (spec, Assumptions). Tokenet bærer kun
  brugerens id; rolle og gæstetype læses fra databasen ved hvert kald, så en ændring virker med det
  samme. Middleware: manglende eller ugyldigt token → 401 `UNAUTHENTICATED`; forkert rolle → 403
  `FORBIDDEN`. Log ud sker ved at slette tokenet på klienten.
- **Rationale**: Det er enkelt at teste i Swagger UI, Insomnia og k6.
- **Alternatives considered**: Sessions i httpOnly-cookies er stærkere mod XSS, men kræver
  CSRF-beskyttelse og passer dårligt til Swagger og k6. Det kan overvejes efter eksamen.

## R14. PWA, iPhone-demo og HTTPS (C10, FR-023, FR-025)

- **Decision**: Expo Router med React Native Web. `npx expo export -p web` bygger en statisk PWA,
  som `web`-containeren (nginx) serverer. Den sender `/api` videre til `api`, så frontend og API har
  samme origin og ikke behøver CORS. Til iPhone-demoen bruges en HTTPS-tunnel (fx Cloudflare Quick
  Tunnel) til `web`. Tunnelens adresse sættes i `PUBLIC_WEB_URL`, som bruges i Nets' `returnUrl`
  og `webHooks`. Opsætningen afprøves på fremvisningsnetværket senest 14/12.
- **Rationale**: Service workers og Nets' webhooks kræver HTTPS. Uden tunnel virker flowet
  stadig, fordi tilbagevenden og afstemningsjobbet verificerer betalingen.
- **Alternatives considered**: Expo Go. Constitution kræver en PWA i browseren.

## R15. Testmiljøet skal kunne ses: testkort, simuleret MobilePay og Face ID (C3, C7, FR-017a)

> **Ændret 2026-12-09 efter browsertest**: Den simulerede Apple Pay bruger ikke længere WebAuthn
> eller to tryk. Appen viser et link og på computeren en QR-kode (`approvalUrl`), der åbner et
> iOS-lignende ark på telefonen (`/wallet/{linkToken}`, uden login). "Betal med Face ID" viser en
> simuleret Face ID-animation og godkender; "Annullér" afviser. Linket er et JWT med
> `aud = simulated-wallet`, der kun gælder den ene simulerede betaling i 15 minutter og ikke kan
> bruges som login. Testkort-panelet har et valg mellem "Visa – godkendes", "Mastercard –
> godkendes" og "Afvis betaling" og står ved siden af eller over Nets' formular. Se plan.md.
