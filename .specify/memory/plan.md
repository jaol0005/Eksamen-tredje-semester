# Implementation Plan: Fase 1 – Frokostbetaling med digital betalingsbekræftelse

**Branch**: `Kena` (feature `001-frokostbetaling`) | **Date**: 2026-12-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `.specify/memory/spec.md` (opdateret 2026-12-09 efter
`/speckit-clarify`)

**Constitution**: versionsforslag 2.0.0 (`.specify/memory/constitution.md`, afventer gruppens
godkendelse)

**Designfiler**: [research-fase1.md](../research-fase1.md) ·
[data-model-fase1.md](../data-model-fase1.md) ·
[contracts/openapi-core.yaml](./contracts/openapi-core.yaml) ·
[quickstart.md](../quickstart.md)

## Summary

Gæsten opretter en profil, vælger standard-HUB og betaler for én frokost i højst 3 trin:

- **Kort** i Nets' testmiljø. Nets' kortformular vises inde i appens betalingsside, og Nets'
  testkort står nedenunder med en "Kopiér"-knap til hvert felt.
- **MobilePay** i Nets' testmiljø, hvis testaftalen understøtter det, og ellers på en simuleret
  skærm.
- **Apple Pay** altid på en simuleret skærm.

Backenden låser pris og gæstetype og opretter købet og betalingen i én databasetransaktion. Den
bekræfter først betalingen, når den selv har hentet status hos gatewayen, fundet det rigtige beløb
og den rigtige reference og trukket beløbet. Derefter viser appen en betalingsskærm med
"Testbetaling", dato, salgssted og dagens visuelle udtryk: en farve (af 7) og et symbol (af 12),
som serveren vælger ud fra den danske dato og en hemmelig nøgle. Skærmen kan åbnes til og med kl.
23.59.59 dansk tid.

Admin vedligeholder stamdata og bekræfter gæstetyper. Gæster kan selv blive bekræftet intern med
en verificeret arbejdsmail fra en lejer. Kassedata for september og oktober 2026 importeres fra
kassesystemets Excel-filer, og skemaet `reporting` giver Tableau læseadgang til appdata og
historiske data, adskilt på Kilde og Testbetaling.

**Fase 1 ejer den fælles kerne**: projektskelet, Docker Compose, login og roller, modulerne
`users`, `locations`, `catalog`, `payments`, `lunch` og `import`, gateway-adapterne, importen og
reporting-skemaet. Fase 2 (takeaway) og fase 3 bygger videre uden at ændre kernen (se "Udvidelse
med fase 2 og fase 3").

## Technical Context

**Language/Version**: Node.js 22 LTS (JavaScript, ESM) i backenden; TypeScript i
Expo-frontenden

**Primary Dependencies**:

- **Backend**: Express 5, `pg`, `node-pg-migrate`, `zod`, `swagger-ui-express` + `yaml`,
  `jsonwebtoken`, `bcrypt`, `pino` + `pino-http`, `exceljs` og `nodemailer`
- **Frontend**: Expo SDK med Expo Router og React Native Web (PWA) og `react-native-reanimated`
  til betalingsskærmen
- **Drift**: nginx (serverer PWA'en og sender `/api` videre), Mailpit (fanger mails) og k6

**Storage**: PostgreSQL 17 med udvidelserne `pgcrypto`, `citext` og `btree_gist`

**Testing**: Vitest og Supertest mod en separat testdatabase. Betalingsgatewayen erstattes af
`FakeNetsGateway`. k6 bruges til belastningstest, og Insomnia og Swagger UI til manuel test.

**Target Platform**: Docker Compose på Windows, macOS og Linux. PWA i browseren på iPhone (Safari),
tablet og computer.

**Project Type**: Webapplikation (frontend, REST API og database)

**Performance Goals**: Statusopslag på betalinger under 2 s (p95) ved 30 køb pr. minut (krav:
mindst 22, FR-024, SC-002)

**Constraints**:

- Ingen kortdata på egen server. Kun Nets' testmiljø eller tydeligt mærket simulering.
- Beløb i øre. UTC i databasen og dansk tid i brugerfladen.
- Danske tekster og engelske navne i kode.
- Ingen saldo eller wallet.
- Timeouts: Nets 8 s; databasen 3 s for forbindelse og 5 s for forespørgsler.

**Scale/Scope**:

- Ca. 25.500 frokoster pr. måned (KD sep 2026: 25.458) på 5 salgssteder i 3 HUB'er.
- Spidsbelastning ca. 11 transaktioner pr. minut kl. 11.30–11.44.
- 3 roller, ca. 20 skærme og 41 API-operationer.

**NEEDS CLARIFICATION**: Ingen. Følgende tjekkes under implementeringen (research R1 og R2):

- om Nets' testaftale har MobilePay
- om `termsUrl` er påkrævet
- om `returnUrl` skal være HTTPS

Planen virker i begge tilfælde.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Princip | Hvordan planen overholder det | Status |
|---|---|---|---|
| 1 | Sporbarhed | Planen bygger kun det, spec'en kræver (FR-001–FR-034, FR-005a, FR-017a, FR-031a). Der er ingen saldo, ingen scanning og ingen rapporter i appen. Hvert endpoint i kontrakten nævner sit FR. Tasks skal henvise til FR'er. | ✅ |
| 2 | Betalingsstatus bekræftes af Nets | `PaymentService.verify()` henter status hos gatewayen, tjekker reference og beløb, trækker beløbet og bekræfter i én transaktion (R4). En melding fra klienten udløser kun `verify()`. PK på `payment_confirmations` og rækkelåsen giver én bekræftelse. Afviste, annullerede, udløbne og afventende betalinger åbner aldrig betalingsskærmen. Simulerede betalinger (Apple Pay altid, MobilePay uden Nets-testflow) verificeres hos den simulerede gateway efter de samme regler. Det tillader forslaget til princip 2, som blev præciseret 2026-12-09. | ✅ |
| 3 | Digital betalingsbekræftelse | `GET /lunch/purchases/{id}/receipt` kræver en bekræftet betaling fra i dag. Skærmen viser "Testbetaling", ugedag og dato, salgssted og dagens udtryk (farve og symbol, R6). Mønsteret bevæger sig, uret går, og berøring giver en ringeffekt. **BØR** "visuelle udtryk skifter fra dag til dag" er opfyldt: to dage i træk har aldrig samme farve. Der er ingen scanning og intet trin for kokkene. | ✅ |
| 4 | Hurtigt og enkelt | Højst 3 trin (FR-010): (1) vælg frokost på standard-HUB'ens salgssted, (2) vælg metode og "Betal" med prisen vist, (3) udfyld og godkend på betalingssiden. Danske fejlbeskeder med næste skridt (feltet `message` og `Error.message`). k6: 30 køb pr. minut, p95 < 2 s for statusopslag (R11). Brugerfladen afprøves på mobil, tablet og computer. | ✅ |
| 5 | Data og priser | Prisen slås op på serveren ud fra den bekræftede gæstetype. Strikse skemaer afviser `price`, `amountOre` og `guestType` med 400. Beløb og gæstetype låses på `payments`. `timestamptz` i UTC og visning i `Europe/Copenhagen`. `source` og `is_test` er hvert sit felt. Importen skriver kun i sine egne tabeller. Manglende værdier vises som "Ukendt". Interviewtal står som estimater i spec'en. | ✅ |
| 6 | Tableau og måling før og efter | `reporting.v_sales` (visning a–c), `v_quarter_activity` (visning d, 12 kvarterer), `v_sales_points` (HUB1 har tre salgssteder) og `v_daily_sales` (FR-034). Septembertallene afstemmes (25.458 frokoster og 81.367.550 øre). Betalingsgraden måles ikke i appen. | ✅ |
| 7 | Sikkerhed, roller og betaling | Rollerne `guest`, `staff` og `admin` med fælles middleware (401/403). Intern gæstetype kræver en verificeret arbejdsmail fra en lejer eller admin (R7). Alt input valideres med zod. Secrets ligger kun i `.env`, og `.env.example` er i git. pino fjerner `authorization`, `password`, `token` og `phoneNumber` fra logs. Kortdata indtastes kun i Nets' indlejrede formular; testkortene kopieres via udklipsholderen og når aldrig vores server. Alle betalingsskærme viser "TESTMILJØ – ingen rigtige penge", og `is_test` er altid sand. Metoderne står i R2 og R15. Simulerede metoder vises og registreres som "Simuleret", som forslaget til princip 7 kræver efter præciseringen 2026-12-09. | ✅ |
| 8 | Lagdelt arkitektur | Expo-PWA → Express REST API → PostgreSQL. Frontenden har ingen databaseadgang. Modulerne er `users`, `locations`, `catalog`, `payments`, `lunch` og `import` (+ `reporting` som views). Interfacene `PaymentGateway` og `PosImportAdapter` (R3). OpenAPI 3.1 med Swagger UI på `/api/docs`, fælles fejlformat og endpoints til brugere, HUB'er, salgssteder, produkter, priser og betalinger. Fase 2 og fase 3 tilføjes som nye moduler. | ✅ |
| 9 | Dataintegritet | Tabeller i 3NF med PK og FK; HUB og salgssted er separate tabeller; beløb er `integer` i øre; køb og betaling oprettes i én transaktion, og bekræftelse og status skrives i én transaktion; migrationerne er versionerede. Kravet om en "reference til bruger, HUB, salgssted og tidspunkt" for hver betaling er opfyldt med `user_id`, `sales_point_id` (FK; HUB følger af salgsstedet, som også har FK til `hubs`) og `created_at`. HUB gemmes ikke en gang til, fordi det ville bryde 3NF. Testen "fejl under bekræftelsen ruller alt tilbage" står i Teststrategi. **BØR** 3NF: tre bevidste afvigelser er begrundet i data-model-fase1.md (låste kopier af pris og gæstetype, konstante felter for Kilde og Testbetaling, status sammen med bekræftelse). | ✅ |
| 10 | Drift med én kommando | `docker compose up --build` starter `db`, `api`, `web` og `mail` med healthchecks. `api` kører migrationer og seed ved opstart. Miljøerne konfigureres med `NODE_ENV` og en `.env` pr. miljø. Timeouts mod Nets og databasen (R5). Kritiske fejl logges med tid, `requestId` og `paymentId`. README beskriver opstart, iPhone-demo, import og demoforløb. | ✅ |
| 11 | Test | Alle punkter i princippet er dækket af automatiske tests (se "Teststrategi"). k6-rapport. Et demoforløb mod Nets' testmiljø dokumenteres i testrapporten. Testene skal bestå før merge til main. | ✅ |
| 12 | AI og ejerskab | Promptloggen `docs/prompts/2026-12-08-speckit-workflow-fase1-2.md` opdateres efter hvert trin. Spec, plan, tasks og kontrakt opdateres samlet ved ændringer. Rettelsen af importformatet under planlægningen står i spec'en (Clarifications). | ✅ |

**Gate-resultat**: Bestået. Gruppen har præciseret princip 2 og 7 i versionsforslag 2.0.0
(2026-12-09), så betalingsmetoder, som Nets' testmiljø ikke understøtter, må simuleres, når de
vises og registreres som "Simuleret". Præciseringen gælder først, når gruppen har vedtaget
forslaget (Governance). Bliver den ikke vedtaget, skal Apple Pay og den simulerede MobilePay tages
ud igen.

**Re-check efter Phase 1 design**: Datamodellen og kontrakten ændrer ikke vurderingen. Ét forhold
er noteret: De historiske kvarterer gemmes som dansk klokkeslæt (`time`) og ikke i UTC, fordi
filerne kun har summerede tal pr. kvarter (FR-031a). Det er ikke en afvigelse fra C5, da der ikke
findes tidspunkter for de enkelte transaktioner.

**Forbehold**: Constitution 2.0.0 er endnu ikke vedtaget. Planen tjekkes igen, hvis forslaget
ændres.

## Project Structure

### Documentation (this feature)

```text
.specify/
├── research-fase1.md        # Phase 0 (fase 1)
├── data-model-fase1.md      # Phase 1 (fase 1, ejer de fælles tabeller)
├── quickstart.md            # Phase 1 (fase 1)
├── research.md              # fase 2
├── data-model.md            # fase 2
├── quickstart2.md           # fase 2
└── memory/
    ├── constitution.md
    ├── spec.md              # fase 1
    ├── plan.md              # denne fil
    ├── tasks.md             # fase 1 (/speckit-tasks 2026-12-09, T001–T103)
    ├── spec2.md, plan2.md, tasks2.md   # fase 2
    └── contracts/
        ├── openapi-core.yaml           # fase 1 og fælles kerne
        └── openapi-takeaway.yaml       # fase 2
```

### Source Code (repository root)

```text
docker-compose.yml                 # db, api, web, mail med healthchecks; k6 i profilen "load"
.env.example                       # alle variabler, ingen rigtige secrets
.gitignore                         # .env, data/kassedata/, exports/, load/results/
README.md                          # opstart, iPhone-demo, import, Tableau og demoforløb

db/
└── init/01-roles.sh               # opretter rollen tableau_reader (adgangskode fra .env)

backend/
├── Dockerfile                     # entrypoint: migrate → seed → start
├── openapi.yaml                   # kontrakten (kopi af contracts/openapi-core.yaml + senere faser)
├── migrations/                    # node-pg-migrate, versioneret i git
├── seed/                          # HUB'er, salgssteder, Frokost og priser, lejere, PLU'er, testbrugere
├── scripts/                       # import.js, export-tableau.js
├── src/
│   ├── app.js                     # Express, pino-http, Swagger UI på /api/docs, routere
│   ├── server.js                  # start, afstemningsjob, graceful shutdown
│   ├── config.js                  # zod-valideret miljø (development/test/production)
│   ├── db/                        # pool med timeouts, withTransaction()
│   ├── http/                      # auth (401/403), validate (zod strict), errors (Error-format), requestId
│   ├── lib/                       # time (UTC ↔ dansk tid), money (øre), daily-theme
│   ├── adapters/
│   │   ├── payment-gateway/       # PaymentGateway, NetsGateway, SimulatedWalletGateway, FakeNetsGateway, GatewayRouter
│   │   ├── pos/                   # PosImportAdapter, XlsxExportAdapter
│   │   └── mail/                  # MailSender (SMTP)
│   └── modules/
│       ├── users/                 # register, login, /me, arbejdsmail, lejere, admin-gæstetype
│       ├── locations/             # hubs, sales-points (+ admin)
│       ├── catalog/               # products, prices, priceFor() (+ admin)
│       ├── payments/              # PaymentService, purpose-handlers, webhook, simulated routes, reconcile-job
│       ├── lunch/                 # menu, purchases, receipt (purpose "lunch")
│       └── import/                # ImportService, PLU-mapping
└── tests/
    ├── unit/                      # daily-theme, time, money, price-validering
    ├── integration/               # API mod testdatabase med FakeNetsGateway
    └── contract/                  # svar valideres mod openapi.yaml

frontend/                          # Expo (React Native Web, PWA)
├── app/
│   ├── (auth)/login.tsx, register.tsx
│   ├── (guest)/index.tsx          # forside: ét kort pr. salgssted i standard-HUB'en (trin 1)
│   ├── (guest)/lunch/…            # metode og "Betal" (trin 2), afventer, retur
│   ├── (guest)/receipt/[id].tsx   # betalingsskærmen
│   ├── (guest)/purchases.tsx      # mine køb
│   ├── (guest)/profile.tsx        # standard-HUB, gæstetype, arbejdsmail
│   ├── (guest)/verify-email.tsx   # åbnes fra linket i mailen
│   ├── (guest)/pay/[purchaseId].tsx   # kortbetaling: Nets' indlejrede formular + testkort-panel (kræver login)
│   ├── (guest)/simulated/[id].tsx     # simuleret MobilePay (nummer, Send, swipe) og Apple Pay (link/QR til telefonen) (kræver login)
│   ├── wallet/[token].tsx         # simuleret Apple Pay-ark på telefonen ("Betal med Face ID"), åbnes via link uden login
│   └── (admin)/…                  # HUB'er, salgssteder, produkter og priser, lejere, gæstetyper
├── src/api/                       # typer og klient genereret fra backend/openapi.yaml
├── src/components/                # PaymentScreen, DailyThemeBackground, StatusBanner, ErrorMessage,
│                                  # TestEnvironmentBanner, NetsEmbeddedCheckout, TestCardsPanel,
│                                  # SwipeToConfirm, WalletSheet ("Betal med Face ID" + simuleret animation), QrCode
├── src/config/test-cards.ts       # Nets' testkort, skrevet af fra Nets' dokumentation (med kildelink)
└── nginx.conf                     # serverer PWA og sender /api videre til api:3000

load/
├── k6/lunch-status.js
└── results/                       # k6 --summary-export (ikke i git)

tableau/
└── madkastellet.twb               # dashboard med visning a–d

data/kassedata/                    # kassesystemets .xlsx-filer (ikke i git; mountes read-only)
```

**Structure Decision**: Webapplikation med `backend/` og `frontend/`, som constitution princip 8
og de teknologiske rammer beskriver. Frokost er sit eget modul (`modules/lunch`), som bruger
`payments` gennem `PaymentService`. Takeaway (fase 2) og fase 3 bliver nye moduler på samme måde.

## Moduler og grænser

| Modul | Ansvar | Ejer tabellerne | Må kalde |
|---|---|---|---|
| `users` | Profil, login, roller, standard-HUB, gæstetype, arbejdsmail, lejere | `users`, `tenants`, `tenant_email_domains`, `email_verifications` | `locations` (findes HUB'en?), `MailSender` |
| `locations` | HUB'er og salgssteder | `hubs`, `sales_points` | – |
| `catalog` | Produkter og priser, `priceFor()` | `products`, `prices` | – |
| `payments` | `PaymentService` (`start`, `verify`, `cancel`, `expire`), formålshandlers, webhook, simulerede ruter, afstemningsjob | `payments`, `payment_confirmations`, `simulated_gateway_payments` | `PaymentGateway` (via `GatewayRouter`) |
| `lunch` | Menu, køb, kvittering, dagens udtryk | `lunch_purchases` | `users`, `locations`, `catalog`, `payments` |
| `import` | Import af kassedata | `pos_items`, `import_runs`, `historical_*` | `locations`, `PosImportAdapter` |
| `reporting` | Kun SQL-views i skemaet `reporting` | – | Læser alle tabeller |

Reglen er, at et modul kun kalder et andet moduls service og aldrig skriver i dets tabeller.
`payments` kender ikke `lunch`. `lunch` registrerer en handler for `purpose = 'lunch'`, og
`PaymentService` kalder den i samme transaktion som bekræftelsen.

Handleren har to funktioner: `onConfirmed(tx, payment)` og `checkoutInfo(paymentId)`, der giver
`{ recordId, pagePath, returnPath, description }`. `PaymentService.openCheckout()` bruger
`checkoutInfo` efter commit til `pageUrl`, `returnUrl` og teksten til Nets, og `recordId` står som
`purchaseId` i `Checkout` og `SimulatedCheckout`. Frokost giver `/pay/{purchaseId}`,
`/lunch/return?purchaseId={purchaseId}` og "Frokost". Så kender `payments` ikke frokostens sider,
og senere faser kan have deres egne (C8; plan2.md, K1 og K2).

## Adapter-interfaces

```text
PaymentGateway
  createPayment({ paymentId, amountOre, method, pageUrl, returnUrl })
      → { gatewayPaymentId, checkout }   # checkout = data til Checkout-skemaet i kontrakten
  describeCheckout(gatewayPaymentId) → checkout   # når betalingssiden genindlæses (ingen ny betaling)
  getPayment(gatewayPaymentId) → { reference, reservedOre, chargedOre, cancelledOre, outcome }
  charge(gatewayPaymentId, amountOre, idempotencyKey) → { chargedOre }
  cancel(gatewayPaymentId) → void
  ├── NetsGateway             kort (og MobilePay, hvis MOBILEPAY_MODE=nets); HTTP mod Nexi Checkout
  ├── SimulatedWalletGateway  Apple Pay altid, MobilePay når MOBILEPAY_MODE=simulated
  └── FakeNetsGateway         kun tests og k6; kan afvise, annullere, være langsom eller gentage

GatewayRouter.for(method) → (channel, gateway)
  card      → nets_test, NetsGateway (FakeNetsGateway når CARD_GATEWAY=fake)
  mobilepay → nets_test, NetsGateway | simulated, SimulatedWalletGateway
  apple_pay → simulated, SimulatedWalletGateway

PosImportAdapter
  parse(fileBuffer, fileName) → PosImportBatch {
    posName, periodMonth, monthly[{plu, itemName, quantity, amountOre}],
    daily[{date, plu, quantity}], quarters[{startLocal, transactions}] }
  └── XlsxExportAdapter   de tre ark i kassesystemets Excel-filer (R9)

PaymentService (modul payments)
  start(tx, { userId, salesPointId, purpose, guestType, method, amountOre, idempotencyKey })
      → { paymentId }                    # i kalderens transaktion; kalder ikke gatewayen
  openCheckout(paymentId) → Checkout     # efter commit: checkoutInfo + gateway.createPayment (NETS_TIMEOUT_MS)
  verify(paymentId, via) · cancel(paymentId, reason) · expire(paymentId)
  registerPurposeHandler(purpose, {
    onConfirmed(tx, payment),                        # i bekræftelsens transaktion
    checkoutInfo(paymentId) → { recordId, pagePath, returnPath, description } })

MailSender
  send({ to, subject, text }) → void
  └── SmtpMailSender      Mailpit i udvikling og demo
```

## Betalingsflow (frokost)

1. **Trin 1**: `GET /api/lunch/menu` (standard-HUB'en, hvis `hubId` ikke er angivet) giver
   standard-HUB'ens aktive salgssteder med Frokost og serverens pris og de mulige metoder (med
   "(simuleret)" i navnet). Forsiden viser ét kort pr. salgssted, fx "Frokost – Kantinen · 61,90
   kr.". Ét tryk på kortet vælger både salgssted og frokost (FR-010).
2. **Trin 2**: Gæsten vælger metode og trykker "Betal". Appen laver et `Idempotency-Key` og kalder
   `POST /api/lunch/purchases`. I én transaktion slår serveren prisen op for den bekræftede
   gæstetype og opretter `payments` med `PaymentService.start(tx, …)` (`pending`, låst beløb og
   gæstetype, `channel`) og `lunch_purchases`. Efter commit kalder `PaymentService.openCheckout()`
   gatewayen og gemmer `gateway_payment_id`. Svaret har et `checkout`-objekt, der fortæller appen, hvordan trin 3
   vises.
3. **Trin 3**: Gæsten udfylder og godkender (FR-017a, research R15). Alle skærme har øverst
   banneret "TESTMILJØ – ingen rigtige penge" og derudover "Nets testmiljø" eller "Simuleret".
   - **Kort** (`/pay/{purchaseId}`):
     - Nets' kortformular indlæses med `checkout.js`. `NetsGateway` sender
       `checkout.merchantHandlesConsumerData: true` og ingen `consumer`, så formularen kun beder om
       kortnummer, udløbsdato og CVC (dataminimering), og `paymentMethodsConfiguration:
       [{ name: 'Card', enabled: true }]`, så kun kort kan vælges, og Nets' Apple Pay- og
       ekspresknapper ikke vises (MobilePay via Nets: `[{ name: 'MobilePay', enabled: true }]`).
     - Panelet "Testkort fra Nets" står ved siden af formularen på brede skærme og lige over den på
       mobil. Gæsten vælger "Visa – godkendes", "Mastercard – godkendes" eller "Afvis betaling" og
       får kortnummer, udløb og CVC i nummereret rækkefølge med en "Kopiér"-knap pr. felt.
     - Når Nets melder `payment-completed`, går appen til retur-siden. Reserven
       (`CARD_CHECKOUT_MODE=hosted`) viser panelet først og sender derefter gæsten til Nets' hostede
       side.
   - **MobilePay (simuleret)** (`/simulated/{id}`):
     - Gæsten indtaster et mobilnummer, eller trykker "Brug testnummer", og trykker "Send".
     - Derefter står "Anmodning sendt – godkend betalingen", og gæsten swiper "Swipe for at
       betale".
   - **Apple Pay (simuleret)**: `/simulated/{id}` viser et link og på computeren en QR-kode
     (`SimulatedCheckout.approvalUrl`) og venter på svaret. Linket åbner `/wallet/{linkToken}` på
     telefonen uden login: et iOS-lignende ark med beløb, salgssted og "Betal med Face ID". Et tryk
     viser en simuleret Face ID-animation og kalder `POST /payments/simulated/link/{linkToken}/authorize`
     med `confirmation = biometric`; "Annullér" kalder `…/decline`. `linkToken` er et JWT
     (aud `simulated-wallet`), der kun gælder den ene simulerede betaling i 15 minutter og ikke kan
     bruges som login. Computeren går til retur-siden, når den simulerede gateway har fået svar, og
     retur-siden beder backenden verificere (C2).

   De simulerede skærme har også en lille "Afvis"-knap til demoen og sender gæsten til samme
   retur-side.
4. Retur-siden (`/lunch/return?purchaseId=`) kalder `POST /api/lunch/purchases/{id}/verify` én gang og poller derefter
   `GET /api/lunch/purchases/{id}` hvert 2. sekund i op til 30 sekunder. Imens vises "Betalingen
   afventer bekræftelse". Webhooket fra Nets og afstemningsjobbet kalder også `verify()`. Ved
   `confirmed` åbner betalingsskærmen automatisk.
5. Ved `declined`, `cancelled` eller `expired` vises en dansk besked med næste skridt (fx prøv
   igen eller vælg en anden metode). Er status stadig `pending` efter 30 sekunder, vises "Tjek
   igen" og "Annullér betalingen".
6. Har gæsten en afventende frokostbetaling og trykker "Betal" igen med en ny nøgle, svarer API'et
   409 `PAYMENT_PENDING`, og appen tilbyder "Fortsæt betalingen" eller "Annullér". Reglen gælder
   pr. formål, så en afventende takeaway-betaling ikke blokerer frokost (plan2.md K4).

`verify()`, timeouts og afstemningsjobbet er beskrevet i [research R4 og R5](../research-fase1.md#r4-verificering-og-præcis-én-bekræftelse-c2-fr-011-fr-013).

## Betalingsmetoder i Nets testmiljø (C7, FR-017)

| Metode | Testes i Nets testmiljø | Simuleres | Udskudt |
|---|---|---|---|
| Kort | Ja: Nets' indlejrede kortformular med godkendt testkort, afvist testkort og annullering. Testkortene kopieres fra panelet under formularen. Demoens hovedflow | `FakeNetsGateway` i automatiske tests og k6 | Automatisk udfyldning af Nets' felter (ikke muligt) |
| MobilePay | Kun hvis testaftalen har MobilePay (`MOBILEPAY_MODE=nets`). Gruppen spørger Nets' support | Standard: `SimulatedWalletGateway` med mobilnummer, "Send" og "Swipe for at betale", vist som "Simuleret" | Ægte MobilePay-appflow, hvis testaftalen ikke har det |
| Apple Pay | Nej. Nets' egen Apple Pay er slået fra i kortbetalingen (`paymentMethodsConfiguration`) | Altid: `SimulatedWalletGateway` med et iOS-lignende ark på telefonen via link/QR, "Betal med Face ID" og en simuleret Face ID-animation, vist som "Simuleret" | Ægte Apple Pay (kræver et offentligt domæne, der er verificeret hos Apple) |

Testrapporten noterer, om MobilePay endte med at blive testet i Nets' testmiljø eller simuleret
(FR-017).

## Betalingsskærmen og dagens udtryk

- `GET /api/lunch/purchases/{id}/receipt` giver 200 for en bekræftet betaling fra i dag. Ellers
  giver den 409 (ikke bekræftet), 410 (en tidligere dag) eller 404 (en anden brugers køb).
- Frontenden tegner en fuldskærm med "Testbetaling" øverst og "Simuleret", når kanalen er
  simuleret. Derunder kommer ugedag og dato med stor tekst, salgssted og HUB, dagens symbol stort
  og et baggrundsmønster i dagens farve, der bevæger sig langsomt. Nederst er et ur med sekunder.
  Berøring giver en synlig ringeffekt (FR-020).
- Skærmen henter receipt igen, når appen kommer i forgrunden, og ved midnat. Svarer serveren 410,
  lukker skærmen og viser "Betalingen gælder ikke længere" (spec, Edge Cases).
- "Mine køb" viser alle køb. Kun dagens bekræftede køb har "Vis betalingsskærm" (FR-021).

## Gæstetype og arbejdsmail

Se [research R7](../research-fase1.md#r7-arbejdsmail-og-gæstetype-c7-fr-005-fr-005a-fr-027) og
kontraktens `/me/work-email`. Profilen viser status som "Ekstern", "Intern (bekræftet via
arbejdsmail)", "Intern (bekræftet af admin)" eller "Angivet intern – afventer bekræftelse". Admin
ser gæster, der har angivet intern uden at være bekræftet, med `GET
/api/admin/users?unconfirmedInternal=true`.

## Import og Tableau

- **Import**: `docker compose exec api npm run import -- /data/kassedata` læser alle `.xlsx`-filer
  i mappen. Hver fil importeres i én transaktion (R9) og giver en linje i resultatet:
  "Importeret", "Allerede importeret" eller "Afvist: <årsag>". Importen skriver aldrig i
  appens tabeller.
- **Tableau**: Rollen `tableau_reader` har kun `SELECT` på skemaet `reporting` (R10). Tableau
  Desktop forbinder til `localhost:5432`. Reserve: `npm run export:tableau` skriver CSV-filer til
  `./exports/`.
- **Dashboardet** `tableau/madkastellet.twb` har visning a–d for HUB1–3 og en tekst om HUB1's tre
  salgssteder. Testbetalinger og simulerede betalinger kan filtreres på `source`, `is_test` og
  `payment_channel`.

## Teststrategi (C11)

| Punkt i princip 11 | Automatiske tests (Vitest og Supertest, `FakeNetsGateway`) | FR/SC |
|---|---|---|
| Betaling vises først som betalt efter verificering | `verify` med `outcome = charged` giver `confirmed` og en række i `payment_confirmations`. Før det giver `receipt` 409, og `canShowReceipt` er false. En "betalt"-besked fra klienten findes ikke i API'et | FR-011, SC-003 |
| Afventende, afviste og annullerede betalinger | Gatewayen svarer `reserved_only`, `declined` og `cancelled`. Der kommer ingen bekræftelse, og receipt giver 409. Afstemningsjobbet sætter `expired` efter 15 minutter (med falsk ur). En annullering fra gæsten giver `cancelled` | FR-012, FR-014 |
| Gatewayen svarer ikke | `FakeNetsGateway` med en forsinkelse over `NETS_TIMEOUT_MS`. Køb giver 504, og betalingen er stadig `pending`. Det næste `verify` gør den færdig | FR-014, C10 |
| Databasen svarer ikke | En anden forbindelse låser rækken, og `lock_timeout` eller `statement_timeout` udløses. Svaret er 503, og der er ingen bekræftelse og ingen halv betaling | FR-014, C9 |
| Fejl under bekræftelsen ruller alt tilbage | En test-handler for `purpose = 'lunch'` kaster en fejl i `onConfirmed`. Efter `verify` er der ingen række i `payment_confirmations`, status er stadig `pending`, og et senere `verify` uden fejl bekræfter betalingen én gang. Testen gentages i fase 2 for takeaway-bestillinger (C9) | FR-013, C9 |
| Gentagne og samtidige bekræftelser | 10 samtidige `verify` + webhook + job på samme betaling giver præcis 1 række i `payment_confirmations` og ét `charge`-kald. Samme `Idempotency-Key` to gange giver samme betaling | FR-013, SC-003 |
| Intern og ekstern pris; pris eller gæstetype fra klienten | Ekstern 6.190 øre. Intern bekræftet via arbejdsmail eller admin 3.095 øre. Angivet intern uden bekræftelse 6.190 øre. `price`, `amountOre` eller `guestType` i et køb giver 400, og ingen betaling oprettes. En prisændring efter oprettelsen ændrer ikke beløbet | FR-005–FR-008, SC-004 |
| Arbejdsmail | Linket virker én gang og ikke efter 24 timer (410). Samme arbejdsmail på to konti giver 409. Et domæne uden lejer giver stadig ekstern. Ny arbejdsmail fjerner den automatiske bekræftelse | FR-005a |
| 401, 403 og øvrige fejlkoder | Alle beskyttede endpoints uden token giver 401. Gæst og personale på `/admin/*` giver 403. Svarformatet valideres mod `Error` i kontrakten (contract-tests) | FR-003, FR-004 |
| Import og adskillelse | En testfil (anonymiseret, lille `.xlsx` i `backend/tests/fixtures/`) importeres med de forventede summer. Samme fil igen giver "Allerede importeret" og 0 nye rækker. En fil med et manglende ark afvises helt. Appbetalinger er uændrede (checksum før og efter). `v_sales` skelner Kilde og Testbetaling | FR-029, FR-031, FR-031a, SC-008 |
| Tableau kan kun læse | `INSERT` og `UPDATE` som `tableau_reader` giver "permission denied" | FR-032 |
| Dagens udtryk og betalingsdag | 60 datoer i træk og 3 år: to dage i træk har aldrig samme farve; samme dato giver samme udtryk. 23.59.59 dansk tid giver 200 og 00.00.00 giver 410 | FR-019, FR-021, SC-006 |
| UTC og vintertid | 11.30 dansk tid er 09.30 UTC den 15/9 og 10.30 UTC den 26/10-2026, og begge vises som 11.30 | FR-030, SC-010 |
| Simulerede metoder | Apple Pay uden `confirmation` eller med en ukendt værdi giver 400; `double_tap` og `biometric` godkender. MobilePay uden `swipeConfirmed = true` eller med et mobilnummer, der ikke har 8 cifre, giver 400. Mobilnummeret findes hverken i databasen eller i loggen. `channel = simulated` står i `v_sales`. `Checkout.banners` indeholder altid "TESTMILJØ – ingen rigtige penge" og ved simulering "Simuleret" | FR-017, FR-017a |
| Logs uden secrets | En testkørsel med login, køb og arbejdsmail. Loggen indeholder ikke adgangskoden, tokenet, mobilnummeret eller `NETS_SECRET_KEY` | FR-016, C7 |

**Belastningstest (SC-002)**: k6 som beskrevet i [research R11](../research-fase1.md#r11-belastningstest-med-k6-c4-fr-024-sc-002).
Testen måler `http_req_duration{name:status}` p95 og fejler, hvis den er 2000 ms eller mere.
Resultatet fra `load/results/summary.json` står i testrapporten sammen med antal køb pr. minut og
hardware.

**Manuelt**:

- Demoforløbet mod Nets' testmiljø med godkendt kort, afvist kort og annullering (quickstart
  afsnit 3), dokumenteret med skærmbilleder.
- Trintælling (SC-001).
- Brugerfladen på iPhone, iPad og computer.
- Endpoints og fejlkoder i Swagger UI og Insomnia.

**Før merge til main**: `docker compose run --rm api npm test` skal bestå, og resultatet står i
pull requesten.

## Drift, timeouts, logning og opstart (C10)

- **Compose-services**:
  - `db` (postgres:17, healthcheck `pg_isready`, volume, port 5432 til Tableau)
  - `api` (healthcheck `GET /api/health`, som også spørger databasen)
  - `web` (nginx, healthcheck `GET /`)
  - `mail` (Mailpit, healthcheck `/mailpit readyz`, UI på 8025)
  - `k6` (profilen `load`)

  `api` venter på, at `db` er healthy, og `web` venter på `api`.
- **Opstart**: `api`'s entrypoint kører `node-pg-migrate up` og seed (idempotent upserts, når
  `SEED_ON_START=true`) og starter derefter serveren. Seed indlæser:
  - HUB1–3 og de fem salgssteder
  - Frokost med priser
  - to lejere med `.test`-domæner
  - PLU 378 og 381
  - testbrugere: admin, personale, ekstern gæst, gæst bekræftet intern via arbejdsmail og gæst,
    der har angivet intern uden bekræftelse
- **Miljøer**: `NODE_ENV=development|test|production`. `config.js` validerer variablerne med zod.
  - I `production` nægter API'et at starte med pladsholderværdier for secrets.
  - I `test` er `CARD_GATEWAY=fake`, og databasen er `madkastellet_test`.
- **Timeouts**: Nets 8 s. Databasen: forbindelse 3 s, `statement_timeout` 5 s og `lock_timeout`
  2 s. Afventende betalinger udløber efter 15 minutter (R5).
- **Logning**: pino (JSON) med `requestId` på hver linje.
  - `redact`: `req.headers.authorization`, `req.headers.cookie`, `*.password`, `*.token`,
    `*.phoneNumber` og `*.workEmailToken`.
  - Kritiske fejl (`error`) har tid, `requestId` og `paymentId`: gatewayfejl, beløb, der ikke
    stemmer, og en sen bekræftelse af en udløbet betaling.
- **`.env.example`**:

  ```text
  NODE_ENV  PORT  PUBLIC_WEB_URL
  POSTGRES_USER  POSTGRES_PASSWORD  POSTGRES_DB  DB_HOST  DB_PORT  TABLEAU_READER_PASSWORD
  JWT_SECRET  DAILY_THEME_SECRET
  NETS_API_URL  NETS_SECRET_KEY  NETS_CHECKOUT_KEY  NETS_WEBHOOK_AUTH  NETS_TIMEOUT_MS
  CARD_CHECKOUT_MODE
  CARD_GATEWAY  MOBILEPAY_MODE  PENDING_EXPIRY_MINUTES
  DB_CONNECT_TIMEOUT_MS  DB_STATEMENT_TIMEOUT_MS
  SMTP_HOST  SMTP_PORT  MAIL_FROM
  SEED_ON_START  SEED_USER_PASSWORD
  ```

- **iPhone-demo**: Se [research R14](../research-fase1.md#r14-pwa-iphone-demo-og-https-c10-fr-023-fr-025).
  Opsætningen afprøves på fremvisningsnetværket senest 14/12.

## Udvidelse med fase 2 og fase 3 (C8)

**Fase 2 (takeaway)** tilføjer modulet `takeaway` uden at ændre kernen:

- `products.kind = 'takeaway'` og `purpose = 'takeaway'` (nye tilladte værdier i
  `CHECK`-reglerne via en ny migration).
- Egne tabeller (`takeaway_orders`, `takeaway_order_lines` og indstillinger).
- En handler, der registreres for `purpose = 'takeaway'`, så bestillingen bliver betalt i samme
  transaktion som bekræftelsen. Det giver højst én betalt bestilling pr. betaling (C2). Handlerens
  `checkoutInfo` giver takeaways egne betalings- og retur-sider.
- PLU'er for takeaway i `pos_items` og rækker i `reporting.v_sales`. Frokostgrenene i `v_sales` og
  `v_daily_sales` filtrerer allerede på `purpose = 'lunch'`, så takeaway aldrig tælles som frokost.
- Personales oversigt bruger rollen `staff`, som allerede findes.

**Fase 3 (mødeforplejning og lokalebooking)** følger samme mønster: nye moduler, nye
`products.kind` og `purpose`, egne tabeller og handlers. `payments`, `catalog`, `users` og
`locations` ændres ikke.

**Fase 2's filer** ([plan2.md](./plan2.md), `spec2.md`, `research.md`, `data-model.md`,
`quickstart2.md` og `openapi-takeaway.yaml`) er lavet igen 2026-12-09 med `sales_points`,
`tenants`, de fem værdier i `payments.status` og spec2's FR-numre. Kontrakten tilføjer kun
takeaway-paths. De tre huller i kernen, som plan2.md fandt (K1–K3), er rettet i denne plan,
tasks.md, research-fase1.md, data-model-fase1.md og openapi-core.yaml samme dag.

## Complexity Tracking

| Tilføjelse eller afvigelse | Hvorfor den er nødvendig | Enklere alternativ, der blev fravalgt |
|---|---|---|
| Simulerede betalinger (Apple Pay altid, MobilePay uden testflow) | Gruppen besluttede i clarify, at alle tre metoder skal kunne vises på iPhone. Nets' testmiljø dokumenterer kun kort og faktura. Simuleringen går gennem samme adapter og samme verificeringsregler og er tydeligt mærket "Simuleret" i appen og i data. Princip 2 og 7 i versionsforslag 2.0.0 er præciseret, så det er tilladt (2026-12-09; afventer vedtagelse) | Kun kort (MobilePay og Apple Pay udskudt): fravalgt af gruppen. At gennemføre wallets med et testkort på Nets' side: blander metode og kanal og opfylder ikke FR-017a |
| Indlejret Nets-checkout (`checkout.js`) i stedet for kun den hostede side | Testkortene skal stå på samme skærm som Nets' kortfelter (FR-017a). Den hostede side er stadig reserve | Kun hostet side: testkortene kan kun vises, før gæsten forlader appen. Egen kortformular med automatisk udfyldning: bryder C2 og C7 og blev fravalgt af gruppen |
| Simuleret Apple Pay-ark på telefonen via link/QR med simuleret Face ID-animation (erstatter WebAuthn og to tryk efter browsertesten 2026-12-09) | Gruppen ønsker, at godkendelsen ligner iOS og sker på telefonen. Linket bærer et kortlivet JWT, der kun gælder den ene simulerede betaling, så telefonen ikke skal logge ind. Animationen er en del af simuleringen og ingen sikkerhedsfunktion; det står i rapporten | WebAuthn med enhedens Face ID: kræver HTTPS og samme enhed og blev fravalgt af gruppen. Nets' rigtige Apple Pay: kræver domæneverificering og bryder C7's krav om tydelig simulering |
| Mailpit-container (`mail`) | FR-005a kræver en verificeret arbejdsmail. Uden en mailserver kan flowet hverken demonstreres eller testes | At skrive linket i loggen strider mod C7 (ingen tokens i logs) |
| Tabellen `simulated_gateway_payments` | Den simulerede gateway skal huske, om betalingen er godkendt, så `verify()` kan spørge den ligesom Nets | Holde tilstanden i hukommelsen: forsvinder ved genstart og virker ikke med afstemningsjobbet |
