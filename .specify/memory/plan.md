# Implementation Plan: Fase 1 – Frokostbetaling med digital betalingsbekræftelse

**Branch**: `001-frokostbetaling` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `.specify/memory/spec.md`

**Constitution**: versionsforslag 2.0.0 (`.specify/memory/constitution.md`, afventer gruppens
godkendelse)

## Summary

Gæsten opretter en profil, vælger standard-HUB og betaler for én frokost med kort, Apple Pay eller
MobilePay på Nets' hostede betalingsside i testmiljøet. Backenden beregner prisen ud fra den
bekræftede gæstetype, opretter købet og betalingen i én databasetransaktion og markerer først
købet som betalt, når den selv har hentet betalingens status hos Nets og fundet det rigtige beløb
og den rigtige reference. Derefter viser appen en digital betalingsskærm med "Testbetaling",
dato, salgssted og dagens visuelle udtryk. Udtrykket beregnes af serveren ud fra datoen og en
hemmelig nøgle, så det skifter hver dag og ikke kan forudsiges. Skærmen er animeret og reagerer
på berøring. Admin vedligeholder HUB'er, salgssteder, produkter, priser og lejernes maildomæner
og bekræfter gæstetyper. Kassedata for september og oktober 2026 importeres fra eksportfilerne,
og et read-only skema `reporting` giver Tableau appdata og historiske data adskilt på kilde.

**Fase 1 ejer den fælles kerne.** Projektskelet, Docker Compose, login og roller, profil og
gæstetype, modulerne `users`, `locations`, `catalog`, `payments` og `import`, betalingsadapteren
mod Nets, importen og reporting-skemaet bygges her og kun her. Fase 2 (takeaway,
[plan2.md](./plan2.md)) bygger videre på kernen gennem `PaymentService` og `reporting.v_sales`.
Se afsnittet "Fælles kerne og fase 2" nederst.

## Technical Context

**Language/Version**: JavaScript (Node.js 22 LTS) i backenden; TypeScript i Expo-frontenden

**Primary Dependencies**: Express 5, `pg`, `node-pg-migrate`, `zod` (validering),
`swagger-ui-express` + `yaml` (OpenAPI), `jsonwebtoken` + `bcrypt` (login), `pino` (logning),
`exceljs` (import af kassedata), `nodemailer` (verificering af lejermail); Expo SDK med Expo Router
og React Native Web (PWA), `react-native-reanimated` til betalingsskærmens animation

**Storage**: PostgreSQL 17

**Testing**: Vitest + Supertest mod en test-database i Docker; betalingsgatewayen erstattes af
`FakePaymentGateway` (C8, C11); k6 til belastningstest; Insomnia og Swagger UI til manuel test

**Target Platform**: Docker Compose på Linux/macOS; PWA i browser på iPhone, tablet og computer

**Project Type**: Webapplikation (frontend + REST API + database)

**Performance Goals**: Opslag af betalingsstatus < 2 s (p95) ved mindst 22 transaktioner i
minuttet (FR-020, SC-002)

**Constraints**: Ingen kortdata på egen server; kun Nets testmiljø; beløb i øre; UTC i databasen
og dansk tid i brugerfladen; danske tekster og engelske navne i kode; ingen saldo eller wallet

**Scale/Scope**: Ca. 25.500 frokoster pr. måned (KD sep 2026: 25.458) på 5 salgssteder i 3 HUB'er;
spidsbelastning ca. 11 transaktioner i minuttet kl. 11.30–11.44; 3 roller; 2 lejer-maildomæner i
seed som eksempel

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Princip | Hvordan planen overholder det | Status |
|---|---|---|---|
| 1 | Sporbarhed | Hver task i [tasks.md](./tasks.md) henviser til et FR i spec.md, og hvert FR har en kilde (spec, Kildenøgle). Planen tilføjer ingen funktioner ud over spec: ingen saldo, ingen scanning, ingen rapporter i appen. | ✅ |
| 2 | Betalingsstatus bekræftes af Nets | `PaymentService.verify()` henter betalingen hos Nets (`GET /v1/payments/{id}`), tjekker reference og reserveret beløb og trækker beløbet, før købet bliver betalt. Tilbagevenden fra Nets og webhooket udløser kun `verify()`. `UNIQUE(gateway_payment_id)`, `UNIQUE(lunch_purchases.payment_id)` og en rækkelås giver én bekræftelse. Betalingsskærmen kræver `payments.status = 'confirmed'`. | ✅ |
| 3 | Digital betalingsbekræftelse | `GET /api/lunch/purchases/{id}/receipt` returnerer kun data for en bekræftet betaling fra i dag (dansk tid). Skærmen viser "Testbetaling", dato, HUB og salgssted og dagens tema: farver, symbol og mønster, som serveren beregner med HMAC-SHA256 af datoen og `DAILY_THEME_SECRET` ([research-fase1.md](../research-fase1.md#r4)). Skærmen er animeret, reagerer på berøring og viser et ur, der går. Ingen scanning og intet godkendelsestrin for kokkene. | ✅ |
| 4 | Hurtigt og enkelt | Højst 3 trin (FR-006): vælg frokost (standard-HUB og sidste salgssted forvalgt), vælg metode og "Betal", godkend hos Nets. Danske fejlbeskeder med næste skridt. k6-scenariet `load/k6/lunch.js` kører 30 køb/min i 5 min og kræver p95 < 2 s for statusopslag ([research-fase1.md](../research-fase1.md#r7)). | ✅ |
| 5 | Data og priser | Prisen slås op i `catalog` ud fra `users.confirmed_guest_type`; zod-skemaet er `strict()`, så `price`, `amount` og `guestType` i en request giver 400. `timestamptz` i UTC og visning med `Europe/Copenhagen`; `service_date` er den danske dato. `source` og `is_test` på hver betaling. Importerede data har `source = 'import'`, og manglende værdier vises som "Ukendt". | ✅ |
| 6 | Tableau og før/efter | Skemaet `reporting` har `v_sales` (app + import), `v_hourly_activity` (visning d) og `v_outlets` (HUB1 = 3 salgssteder). Importen afstemmes: september 25.458 frokoster og 81.367.550 øre. Datagrundlaget har betalte frokoster pr. HUB, salgssted og dag (FR-029); betalingsgraden måles ikke i appen. | ✅ |
| 7 | Sikkerhed og roller | Roller `guest`, `staff`, `admin`; 401/403 via fælles middleware. Intern gæstetype bekræftes kun ved verificeret lejermail (engangslink med udløb) eller af admin. Kun Nets' hostede side; ingen kortdata. `.env` i `.gitignore`. pino redigerer `authorization`, `password`, `token`. Tabel over kort, Apple Pay og MobilePay i [research-fase1.md](../research-fase1.md#r2) (FR-012). | ✅ |
| 8 | Lagdelt arkitektur | Expo-PWA → Express REST API → PostgreSQL. Selvstændige moduler: `users`, `locations`, `catalog`, `payments`, `lunch` og `import` (fase 2 tilføjer `takeaway`). `PaymentGateway`- og `PosImportAdapter`-interfaces. Kontrakt i [contracts/openapi-core.yaml](./contracts/openapi-core.yaml) med endpoints til brugere, HUB'er, salgssteder, produkter, priser og betalinger. Swagger UI på `/api/docs`. Fase 3 tilføjes som nye moduler, der kalder `PaymentService` og `catalog` uden at ændre dem. | ✅ |
| 9 | Dataintegritet | 3NF-tabeller med PK/FK ([data-model-fase1.md](../data-model-fase1.md)); HUB og salgssted er separate tabeller; beløb `integer` i øre; køb + betaling i én transaktion; versionerede migrationer. Bevidst denormalisering: `payments.guest_type` og `amount_ore` er kopier fra købstidspunktet, så en prisændring ikke ændrer betalte køb (FR-021). | ✅ |
| 10 | Drift med én kommando | `docker compose up --build` starter `web`, `api`, `db` og `mail` (Mailpit til verificeringsmails i test) med healthchecks; migrationer og seed køres ved opstart af `api`. Konfiguration via miljøvariabler (`NODE_ENV`, `PAYMENT_GATEWAY` m.fl.). Timeout 10 s mod Nets, `statement_timeout` 5 s og forbindelsestimeout 3 s mod databasen. Kritiske fejl logges med tidspunkt og `paymentId`. README beskriver iPhone-demo, import og demoforløb. | ✅ |
| 11 | Test | Automatiske tests for verificering, afvist/annulleret/afventende, timeout fra Nets og databasen, gentagne og samtidige bekræftelser, pris og gæstetype fra klient, 401/403/400/409, import (afstemning, ingen dubletter, appdata uændret) og read-only Tableau-rolle. k6-rapport og dokumenteret Nets-demo. | ✅ |
| 12 | AI og ejerskab | Promptlog i `docs/prompts/2026-12-07-plan-tasks-fase1.md`; spec, plan og tasks opdateres sammen. | ✅ |

**Re-check efter Phase 1 design**: Datamodellen og kontrakten ændrer ikke vurderingen. Én
afvejning er noteret: Kassedataene er aggregerede (pr. måned, dag eller kvarter), så de historiske
kvarterer gemmes som dansk klokkeslæt (`time`) pr. måned og ikke som `timestamptz`. Det er ikke
en afvigelse fra C5, fordi der ikke findes et tidspunkt for den enkelte transaktion at gemme i UTC.

**Forbehold**: Constitution 2.0.0 er endnu ikke vedtaget af gruppen. Planen skal tjekkes igen,
hvis versionsforslaget ændres, før det vedtages.

## Project Structure

### Documentation (this feature)

```text
.specify/
├── research-fase1.md    # Phase 0 (fase 1)
├── data-model-fase1.md  # Phase 1 (fase 1, ejer de fælles tabeller)
├── quickstart.md        # Phase 1 (fase 1)
├── research.md          # fase 2
├── data-model.md        # fase 2
├── quickstart2.md       # fase 2
└── memory/
    ├── constitution.md
    ├── spec.md          # fase 1
    ├── plan.md          # denne fil
    ├── tasks.md         # fase 1 (/speckit-tasks)
    ├── spec2.md, plan2.md, tasks2.md   # fase 2
    └── contracts/
        ├── openapi-core.yaml           # fase 1 og fælles kerne
        └── openapi-takeaway.yaml       # fase 2
```

### Source Code (repository root)

```text
docker-compose.yml               # web (PWA), api, db, mail (Mailpit) med healthchecks; k6 som engangsjob (profil "load")
.env.example

backend/
├── openapi.yaml                 # samlet kontrakt (core + takeaway)
├── migrations/                  # node-pg-migrate, versioneret i git
├── seed/                        # testdata (C10)
├── src/
│   ├── app.js                   # Express, Swagger UI på /api/docs, /api/health
│   ├── server.js                # migrationer, jobs, listen
│   ├── config.js                # miljøvariabler pr. miljø
│   ├── db/                      # pool, withTransaction(), timeouts
│   ├── middleware/              # auth (401/403), validate (zod strict), errors
│   ├── adapters/
│   │   ├── payment-gateway/     # PaymentGateway, NetsGateway, FakePaymentGateway
│   │   ├── pos/                 # PosImportAdapter, ExcelExportImportAdapter
│   │   └── mail/                # MailSender (SMTP → Mailpit i test)
│   ├── modules/
│   │   ├── users/               # profil, login, standard-HUB, gæstetype, lejere
│   │   ├── locations/           # hubs, outlets
│   │   ├── catalog/             # products, prices (prisopslag pr. gæstetype)
│   │   ├── payments/            # PaymentService (start, verify, onConfirmed-hooks), webhook, expiry-job
│   │   ├── lunch/               # menu, køb, kvittering, dagens tema
│   │   └── import/              # historiske kassedata
│   └── lib/                     # time (UTC/dansk tid), money (øre), daily-theme
└── tests/
    ├── unit/
    ├── integration/
    └── contract/

frontend/                        # Expo (React Native Web, PWA)
├── app/
│   ├── login.tsx, register.tsx
│   ├── (guest)/                 # forside, frokost, betaling, betalingsskærm, mine køb, profil
│   ├── (staff)/                 # tom i fase 1; takeaway i fase 2
│   └── (admin)/                 # stamdata, priser, lejere, gæstetyper
├── src/api/                     # klient genereret ud fra openapi.yaml
└── src/components/              # PaymentScreen, DailyThemePattern, …

load/
└── k6/lunch.js
tableau/
└── madkastellet.twb             # dashboard med visning a–d
```

**Structure Decision**: Webapplikation med `backend/` og `frontend/` som constitution princip 8 og
de teknologiske rammer beskriver. Frokost er ét modul (`modules/lunch`) ved siden af takeaway, så
begge bruger de samme kernemoduler, og fase 3 kan tilføjes på samme måde.

## Betalingsflow (frokost)

1. Gæsten åbner Frokost. Appen henter `GET /api/lunch/menu?outletId=` med forvalgt salgssted
   (standard-HUB; sidst brugte salgssted i HUB'en). Prisen kommer fra serveren. **Trin 1**: vælg
   frokost.
2. **Trin 2**: vælg betalingsmetode og tryk "Betal". `POST /api/lunch/purchases
   {outletId, productId, method}` validerer, slår prisen op ud fra den bekræftede gæstetype og
   opretter `payments` (`pending`, `purpose = 'lunch'`) og `lunch_purchases` i én transaktion.
   `PaymentService.start()` opretter betalingen hos Nets (`POST /v1/payments`) med beløb,
   reference (`lunch_purchases.id`), retur-URL og webhook og returnerer `checkoutUrl`.
   Hvis gæsten allerede har en `pending` frokostbetaling fra de sidste 15 minutter, genbruges den
   i stedet for at oprette en ny, så gæsten ikke trækkes to gange ved et nyt forsøg.
3. **Trin 3**: gæsten godkender på Nets' side og sendes tilbage til `/lunch/return?purchaseId=`.
4. Både tilbagevenden (`POST /api/lunch/purchases/{id}/verify`) og webhooket
   (`POST /api/payments/webhooks/nets`) kalder `PaymentService.verify(paymentId)`, som:
   - låser betalingen (`SELECT … FOR UPDATE`) og returnerer straks, hvis den er `confirmed`
   - henter betalingen hos Nets og tjekker, at reference og reserveret beløb stemmer
   - trækker beløbet (`POST /v1/payments/{id}/charges` med `Idempotency-Key = payment.id`)
   - sætter betalingen `confirmed` og kalder `onConfirmed`-hooket for `purpose = 'lunch'` i
     samme transaktion
5. Appen poller `GET /api/lunch/purchases/{id}` hvert 2. sekund i op til 30 sekunder og viser
   "Betalingen afventer bekræftelse". Når status er `confirmed`, åbnes betalingsskærmen
   automatisk.
6. Afvist eller annulleret hos Nets → `failed` med `failure_reason` (`declined`/`cancelled`),
   og gæsten ser en dansk besked med næste skridt. Intet svar inden for 10 s → forbliver
   `pending`. Et job i API-processen kører hvert 5. minut og annullerer `pending` betalinger
   ældre end 15 minutter hos Nets (`failure_reason = 'expired'`).
7. Hvis databasen ikke svarer inden for timeouten, rulles transaktionen tilbage, og betalingen
   forbliver `pending`; næste `verify()` fra webhook, tilbagevenden eller jobbet gør arbejdet færdigt.

## Betalingsskærmen

- `GET /api/lunch/purchases/{id}/receipt` → 200 med `isTest`, `serviceDate`, `hub`, `outlet`,
  `productName`, `paidAt` og `theme {date, colors[3], symbol, patternSeed}`; 409, hvis betalingen
  ikke er bekræftet; 410, hvis `service_date` ikke er i dag (dansk tid). Gæsten kan kun hente sine
  egne køb (ellers 404).
- Frontenden tegner en fuldskærm med stor dato ("Mandag 7. december"), salgssted, et stort symbol,
  et baggrundsmønster i dagens farver, der bevæger sig langsomt, og et ur med sekunder. Berøring
  giver en synlig ringeffekt (FR-015). "Testbetaling" står øverst (FR-010).
- "Mine køb" (`GET /api/lunch/purchases/mine`) viser historikken; kun dagens bekræftede køb har en
  knap til betalingsskærmen (FR-016).

## Gæstetype og lejermail

- `PATCH /api/me` sætter `defaultHubId` og `declaredGuestType`. `confirmed_guest_type` kan ikke
  sættes af gæsten.
- `POST /api/me/guest-type/email-verification {email}`: hvis domænet findes i `lessee_domains`,
  sendes et engangslink (token gemmes som SHA-256-hash, udløber efter 24 timer).
  `POST /api/me/guest-type/email-verification/confirm {token}` sætter
  `confirmed_guest_type = 'internal'`, `guest_type_confirmed_by = 'email'`. I test og demo fanges
  mailen i Mailpit (`http://localhost:8025`).
- `POST /api/admin/users/{id}/guest-type {confirmedGuestType}` lader admin bekræfte eller fjerne.

## Import og Tableau

- `ExcelExportImportAdapter` læser arkene *PLU rapport Total* (antal og beløb pr. vare og måned),
  *PLU rapport Total (2)* (antal pr. vare og dag) og *Time rapport* (transaktioner pr. kvarter
  for måneden). HUB, salgssted og måned udledes af filnavnet (`HUB1 Kantinen 2026-09-01 -
  2026-09-30.xlsx`).
- PLU 378 = frokost, intern (medarbejder); PLU 381 = frokost, ekstern (gæst). Øvrige varer
  importeres med `sales_type = 'other'` (fase 2 tilføjer `takeaway`).
- Importen er idempotent: `import_runs` har `file_sha256` UNIQUE, og faktatabellerne har
  UNIQUE-nøgler pr. salgssted, periode og vare. Importen skriver aldrig i `payments` eller
  `lunch_purchases`.
- Kommando: `docker compose exec api npm run import -- /data/kassedata/*.xlsx` (filerne mountes
  read-only fra `./data/kassedata`, som ikke ligger i git).
- Tableau forbinder som databaserollen `tableau_reader` med kun `SELECT` på skemaet `reporting`.
  Dashboardet `tableau/madkastellet.twb` har visning a–d og en note om HUB1's tre salgssteder.

## Fælles kerne og fase 2

Disse dele ejes af fase 1 og bygges kun her. tasks2.md bør henvise til fase 1's task-ID'er i
stedet for at bygge dem igen:

| Fælles del | Fase 1 task (tasks.md) | Tilsvarende i tasks2.md |
|---|---|---|
| Setup (mapper, package.json, Expo, Compose, lint) | T001–T005 | T001–T005 |
| Config, db, time, money | T006–T008 | T006–T008 |
| Kernemigration (users, lessees, hubs, outlets, products, prices, payments, staff_outlets) | T009 | T009, del af T011 |
| Auth, errors, validate | T010, T011 | T015, T016 |
| app.js, Swagger, health, logning | T012 | T021 |
| users-modul (login og profil; standard-HUB og gæstetype; admin-bekræftelse) | T013, T045, T047, T048, T053 | T011, T012 |
| locations-modul (læsning; admin-CRUD) | T014, T051 | T010 |
| catalog-modul (prisopslag; admin) | T024, T052 | del af T033, T057 |
| Betalingsadapter, Nets, PaymentService, webhook, expiry-job | T016–T020 | T017–T020, del af T053 |
| Betalingstest (verify, timeout, samtidighed) | T015 | T024 |
| Seed, frontend-klient og login | T021–T023 | T022, T023 |
| Import og reporting-skema | T055–T059 | T013, T014 |
| Dagens visuelle udtryk (genbruges på ordrebekræftelsen) | T039, T041 | bruges af T040 |

Takeaway-specifikke dele bliver i fase 2: `product_outlets`, `takeaway_settings`,
`takeaway_orders`, `takeaway_order_lines`, `products.kind = 'takeaway'`, staff-oversigten,
`sales_type = 'takeaway'` i importen og `takeaway`-rækkerne i `reporting.v_sales`.

## Complexity Tracking

| Tilføjelse | Hvorfor den er nødvendig | Enklere alternativ, der blev fravalgt |
|---|---|---|
| Mailpit-container (`mail`) | FR-003 kræver en verificeret lejermail; uden en mailserver kan flowet ikke demonstreres eller testes | Logge verificeringslinket – strider mod C7 (ingen tokens i logs) |

## Afvigelser under implementeringen (2026-12-08)

Implementeringen følger planen med få afvigelser, som er beskrevet med begrundelse i
`docs/prompts/2026-12-08-implement.md` (afsnit "Afvigelser fra plan og tasks"). De vigtigste:
Nets-referencen er betalingens id; `payments` har også `checkout_url` og `charge_id`; udløbsjobbet
verificerer hos Nets før annullering; en testgateway (`PAYMENT_GATEWAY=fake`) bruges til tests og
offline demo; frontendens personale- og adminsider ligger i `app/staff/` og `app/admin/`, og
animationerne bruger React Natives `Animated` i stedet for `react-native-reanimated`.
