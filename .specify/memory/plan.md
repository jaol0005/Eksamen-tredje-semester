# Implementation Plan: Fase 1 – Frokostbetaling med digital betalingsbekræftelse

**Branch**: `jazmin-implementation` | **Date**: 2026-12-08 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `.specify/memory/spec.md`

**Constitution**: 2.1.0, lokalt godkendt som arbejdsgrundlag for den selvstændige implementering på `jazmin-implementation`; dette er ikke gruppens godkendelse.

## Summary

Gæsten opretter en profil, vælger standard-HUB og betaler for én frokost med testkort på Nets/Nexi's
hostede betalingsside i testmiljøet. Apple Pay og MobilePay er fremtidige muligheder, betinget af
udbyderens understøttelse og virksomhedens aftaler; eventuel simulation mærkes særskilt. Backenden beregner prisen ud fra den
bekræftede gæstetype, opretter købet og betalingen i én databasetransaktion og markerer først
købet som betalt, når den selv har hentet betalingens status hos Nets og fundet det rigtige beløb
og den rigtige reference. Derefter viser appen den eksisterende digitale betalingsskærm med korrekt
gatewaymærkning, beløb, dato, HUB, salgssted og dagens visuelle udtryk. Udtrykket beregnes af
serveren ud fra datoen og en hemmelig nøgle, så det skifter hver dag og ikke kan forudsiges.
Skærmen er animeret og reagerer på berøring; reduced motion deaktiverer bevægelse, og dynamik gør
statiske screenshots lettere at opdage, men beskytter ikke mod skærmoptagelse eller kopiering.
Admin vedligeholder HUB'er, salgssteder, produkter, priser og lejernes maildomæner
og bekræfter gæstetyper. Kassedata for september og oktober 2026 importeres fra eksportfilerne,
og et read-only skema `reporting` giver Tableau appdata og historiske data adskilt på kilde.

**Dette er en selvstændig implementering fra bunden** på `jazmin-implementation`; den eksisterende
gruppekode er reference og genbruges ikke som applikationskode. Krav, research, datamodel og
kontrakter bevares som beslutningsgrundlag. **Fase 1 ejer den fælles kerne.** Projektskelet, Docker Compose, login og roller, profil og
gæstetype, modulerne `users`, `locations`, `catalog`, `payments` og `import`, betalingsadapteren
mod Nets, importen og reporting-skemaet bygges her og kun her. Fase 2 (takeaway,
[plan2.md](./plan2.md)) bygger videre på kernen gennem `PaymentService` og `reporting.v_sales`.
Se afsnittet "Fælles kerne og fase 2" nederst.

## Technical Context

**Language/Version**: Node.js 22 LTS og JavaScript i Express-backenden; TypeScript i React Native/Expo-frontenden

**Primary Dependencies**: Express 5, `pg`, `node-pg-migrate`, `zod` (validering),
`swagger-ui-express` + `yaml` (OpenAPI), `jsonwebtoken` + `bcrypt` (login), `pino` (logning),
`exceljs` (import af kassedata), `nodemailer` (verificering af lejermail); Expo SDK med Expo Router
og React Native Web (PWA), `react-native-reanimated` til betalingsskærmens animation

**Storage**: PostgreSQL 17

**Testing**: Vitest + Supertest, API-kontrakttests og PostgreSQL-testdatabase i Docker; `FakePaymentGateway`
til automatiske/offline tests; særskilt testkortforløb i Nets/Nexi testmiljø; k6 til belastningstest.
Alle disse tests er planlagt og endnu ikke verificeret i den nye implementering.

**Target Platform**: Fælles Expo-kodebase til web/PWA, iOS og Android. Eksamensdemonstration er
PWA via Docker Compose på macOS/Linux; native builds og appbutikspublicering er fremtidig klargøring.

**Project Type**: Multiplatformklient + REST API + PostgreSQL; platformuafhængig forretningslogik

**Performance Goals**: Opslag af betalingsstatus < 2 s (p95) ved mindst 22 transaktioner i
minuttet (FR-020, SC-002)

**Constraints**: Ingen kortdata på egen server; ingen rigtige penge eller appbutikspublicering;
Nets/Nexi testmiljø til reel testkortbetaling og `FakePaymentGateway` til simulerede forløb;
beløb i øre; UTC i databasen
og dansk tid i brugerfladen; danske tekster og engelske navne i kode; ingen intern saldo eller værdipung

**Scale/Scope**: Ca. 25.500 frokoster pr. måned (KD sep 2026: 25.458) på 5 salgssteder i 3 HUB'er;
spidsbelastning ca. 11 transaktioner i minuttet kl. 11.30–11.44; 3 roller; 2 lejer-maildomæner i
seed som eksempel

**HUB-navne**: Kildematerialet dokumenterer HUB1, HUB2 og HUB3 samt antal salgssteder, men ikke
virksomhedsnavnene "HUB Nord", "HUB Syd" eller "HUB Vest". De tre navne i `backend/seed/index.js`
er foreløbige demoetiketter og må ikke præsenteres som verificerede Madkastellet/KLP-navne.

## Constitution Check

*Designvurdering mod Constitution 2.1.0, lokalt godkendt som arbejdsgrundlag; punkterne er planlagte og endnu ikke verificerede.*

| # | Princip | Hvordan planen overholder det | Status |
|---|---|---|---|
| 1 | Sporbarhed | Planlagte tasks skal henvise til FR-001–FR-038 og relevante SC-001–SC-015 samt specifikationskilder; ingen nye funktioner tilføjes. | Planlagt; ikke verificeret |
| 2 | Betaling verificeres af gatewayen | `PaymentService.verify()` henter Nets-status i Nets-miljøet; FakePaymentGateway bruges kun til tests/offline-demo. Backend kontrollerer status, beløb og reference; retur/webhook udløser kun idempotent verificering. Unikke referencer og transaktion beskytter mod gentagelse; kun bekræftet køb kan vise betalingsskærm. | Planlagt; ikke verificeret |
| 3 | Digital betalingsbekræftelse | `GET /api/lunch/purchases/{id}/receipt` returnerer kun data for en bekræftet betaling fra i dag (dansk tid). Den eksisterende skærm viser korrekt gatewaymærkning, beløb, dato, HUB, salgssted, levende ur og dagens servertema. Roterende ringe, pulserende symbol, farvebjælke og berøringsreaktion respekterer reduced motion og blinker ikke. Bevægelse gør screenshots lettere at opdage, men forhindrer ikke skærmoptagelse eller kopiering. Ingen scanning og intet kokkegodkendelsestrin. | Delvist verificeret: API receipt/status smoke-check og web typecheck/export; UI-animation ikke manuelt observeret i browser eller på native enheder |
| 4 | Hurtigt og enkelt | Højst 3 trin (FR-006): vælg frokost (standard-HUB og sidste salgssted forvalgt), vælg metode og "Betal", godkend hos Nets. Danske fejlbeskeder med næste skridt. k6-scenariet `load/k6/lunch.js` kører 30 køb/min i 5 min og kræver p95 < 2 s for statusopslag ([research-fase1.md](../research-fase1.md#r7)). | Planlagt; ikke verificeret |
| 5 | Data og priser | Prisen slås op i `catalog` ud fra `users.confirmed_guest_type`; zod-skemaet er `strict()`, så `price`, `amount` og `guestType` i en request giver 400. `timestamptz` i UTC og visning med `Europe/Copenhagen`; `service_date` er den danske dato. `source` og `is_test` på hver betaling. Importerede data har `source = 'import'`, og manglende værdier vises som "Ukendt". | Planlagt; ikke verificeret |
| 6 | Tableau og før/efter | Skemaet `reporting` har `v_sales` (app + import), `v_hourly_activity` (visning d) og `v_outlets` (HUB1 = 3 salgssteder). Importen afstemmes: september 25.458 frokoster og 81.367.550 øre. Datagrundlaget har betalte frokoster pr. HUB, salgssted og dag (FR-029); betalingsgraden måles ikke i appen. | Planlagt; ikke verificeret |
| 7 | Sikkerhed og roller | Roller `guest`, `staff`, `admin`; fælles middleware håndhæver 401/403 og aktiv `auth_sessions`-jti. Native bearer-token i SecureStore; web JWT kun i HttpOnly/Secure/SameSite=Lax-cookie samt sessionbundet CSRF-token og Origin-kontrol. Intern gæstetype bekræftes kun ved verificeret lejermail eller admin. Kun Nets' hostede side; ingen kortdata. `.env` i `.gitignore`; logs redigerer `authorization`, `cookie`, `password`, `token`. | Planlagt; ikke verificeret |
| 8 | Lagdelt arkitektur | Expo-PWA → Express REST API → PostgreSQL. Selvstændige moduler: `users`, `locations`, `catalog`, `payments`, `lunch` og `import` (fase 2 tilføjer `takeaway`). `PaymentGateway`- og `PosImportAdapter`-interfaces. Kontrakt i [contracts/openapi-core.yaml](./contracts/openapi-core.yaml) med endpoints til brugere, HUB'er, salgssteder, produkter, priser og betalinger. Swagger UI på `/api/docs`. Fase 3 tilføjes som nye moduler, der kalder `PaymentService` og `catalog` uden at ændre dem. | Planlagt; ikke verificeret |
| 9 | Dataintegritet | 3NF-tabeller med PK/FK ([data-model-fase1.md](../data-model-fase1.md)); HUB og salgssted er separate tabeller; beløb `integer` i øre; køb + betaling i én transaktion; versionerede migrationer. Bevidst denormalisering: `payments.guest_type` og `amount_ore` er kopier fra købstidspunktet, så en prisændring ikke ændrer betalte køb (FR-021). | Planlagt; ikke verificeret |
| 10 | Drift med én kommando | `docker compose up --build` starter `web`, `api`, `db` og `mail` (Mailpit til verificeringsmails i test) med healthchecks; migrationer og seed køres ved opstart af `api`. Konfiguration via miljøvariabler (`NODE_ENV`, `PAYMENT_GATEWAY` m.fl.). Timeout 10 s mod Nets, `statement_timeout` 5 s og forbindelsestimeout 3 s mod databasen. Kritiske fejl logges med tidspunkt og `paymentId`. README beskriver iPhone-demo, import og demoforløb. | Planlagt; ikke verificeret |
| 11 | Test | Automatiske tests for verificering, afvist/annulleret/afventende, timeout fra Nets og databasen, gentagne og samtidige bekræftelser, pris og gæstetype fra klient, 401/403/400/409, import (afstemning, ingen dubletter, appdata uændret) og read-only Tableau-rolle. k6-rapport og dokumenteret Nets-demo. | Planlagt; ikke verificeret |
| 12 | Multiplatform (princip 12) | React Native/Expo fælles web/iOS/Android-klient; PWA via Compose; platformadaptere, platformkonfiguration, sikker auth og betalingsretur. | Planlagt; ikke verificeret |
| 13 | AI og ejerskab | Promptlog og forklarbar kode indgår i senere udviklingsarbejde; Spec Kit-filer holdes synkroniserede. | Planlagt; ikke verificeret |

**Status**: Dette er et designforslag for en ny implementering; ingen af planens arkitekturvalg,
acceptkriterier eller testforløb er gennemført eller verificeret endnu. Datamodel, kontrakter,
research, quickstart og Tasks er input/referencefiler og afventer separat opdatering.

**Re-check efter design**: Datamodellen og kontrakten ændrer ikke vurderingen. Én
afvejning er noteret: Kassedataene er aggregerede (pr. måned, dag eller kvarter), så de historiske
kvarterer gemmes som dansk klokkeslæt (`time`) pr. måned og ikke som `timestamptz`. Det er ikke
en afvigelse fra C5, fordi der ikke findes et tidspunkt for den enkelte transaktion at gemme i UTC.

**Forbehold**: Constitution 2.1.0 er godkendt lokalt til denne selvstændige implementering, men
ikke på vegne af gruppen. Planens arkitekturvalg og acceptkriterier er fortsat ikke implementeret
eller verificeret. Nets-testkonto, registrerede HTTPS-adresser og native build-miljø er eksterne
afhængigheder og må ikke beskrives som verificerede, før konkrete testresultater foreligger.

## Fælles multiplatformarkitektur og miljøer

Expo Router og React Native Web deler skærme, navigation og domæne-/forretningslogik mellem web,
iOS og Android. Platformsspecifikke funktioner kapsles bag adapters/moduler (fx `authStorage`,
`paymentReturn` og `apiConfig`); services og domænelag må ikke importere browser- eller native-API'er.
Fælles kode må derfor ikke bruge `window.location` eller `localStorage`. API-klientens base-URL
konfigureres særskilt for web, iOS og Android samt miljø (development/demo/fremtidig production);
URL'er er konfiguration, aldrig hemmeligheder.
Nets-nøgler findes kun i backendens miljøkonfiguration.

Autentificering bruger JWT med `jti` knyttet til en revokerbar `auth_sessions`-række og samme
rollebaserede middleware på alle platforme. Native login svarer med bearer-token, som kun lagres i
Expo SecureStore/OS-beskyttet lager. Web login sætter `__Host-madkastellet_session` med
`HttpOnly; Secure; SameSite=Lax; Path=/` og uden `Domain`; JWT returneres ikke til JavaScript.
Cookie-baserede state-changing kald kræver `X-CSRF-Token` bundet til sessionen samt valideret `Origin`;
webappen henter CSRF-token fra `/auth/csrf`. Compose serverer web og API på samme origin, så der
ikke åbnes for bred CORS. Logout tilbagekalder `jti` i databasen og udløber cookie eller sletter
native token. JWT-udløb kræver nyt login; refresh-tokenflow indgår ikke. Tokens, cookies og
passwords redigeres fra logs. Denne løsning undgår både webtokens i browserlager og en særskilt,
kompleks refresh-token-infrastruktur.

OpenAPI beskriver cookie-session eller native bearer som autentificeringsalternativer på
autentificerede læsekald. Hvert state-changing endpoint beskriver webalternativet som
`cookieAuth` sammen med `csrfToken` og native alternativet som `bearerAuth`. CSRF-token er ikke
et krav for native kald eller cookie-autentificerede læsekald. Uautentificerede auth-endpoints,
healthcheck og Nets-webhook har eksplicitte sikkerhedsregler.

Alle klienter bruger samme REST API og OpenAPI-kontrakter. Platformens API-base-URL konfigureres
separat; hemmeligheder indgår ikke i frontendkonfiguration. Nets' hostede checkout åbnes i
systembrowser eller platformens sikre browser-session. HTTPS Universal Links (iOS) og Android
App Links med domæneverifikation fører native retur ind i Expo Router; web/PWA håndterer samme
HTTPS-rute. Lokal custom scheme kan bruges i udvikling, men er ikke produktionsbevis på ejerskab.
Returadressen indeholder kun køb-/ordre-id, ingen token, betalingshemmelighed eller vilkårlig
redirect. Ved resume henter appen købstatus fra vores API; Nets-retur udløser verificering, men
bekræfter aldrig betalingen. Baggrunds-/suspend-state må kun gemme id'et, og klientpolling går mod
vores API, aldrig Nets direkte. Nets-verificering følger research R1; kontoafhængig registrering af
retur-URL og webhook-autentificering afprøves først ved kontoopsætning.

EAS build-profiler (`development`, `preview`, `production`) og iOS bundle identifier/Android
package identifier konfigureres pr. miljø. Kun profiler og konfiguration planlægges her; native
builds/distribution etableres ikke i eksamensprojektet. PWA bygges og serveres gennem Compose
sammen med API og PostgreSQL. Fysisk telefon-demonstration kræver en HTTPS-adresse, som telefonen
og returflowet kan nå (fx lokalt TLS-proxy eller godkendt HTTPS-tunnel); den konkrete løsning
afklares i deployment-dokumentationen.

**Eksamensmiljø:** Docker Compose starter PWA, API, PostgreSQL, Swagger UI og testmail-service,
med healthchecks, migrations og testdata. `PAYMENT_GATEWAY=fake|nets` vælges eksplicit; Nets
konfiguration bruger kun Nets-testmiljø, `PAYMENT_GATEWAY=nets_test|fake`, og Fake-betalinger vises
som simulerede. HTTPS til telefon-demo
skal være dokumenteret. **Fremtidigt produktionsmiljø:** ekstern hosting af API og database, HTTPS,
secret manager/miljøvariabler, EAS native builds og eventuelt Nets production efter aftaler.
Produktionsmiljøet beskrives, men oprettes ikke i dette projekt.

## Betalings- og sikkerhedsvalg

`PaymentService` afhænger af `PaymentGateway`; `NetsGateway` taler med Nets/Nexi Checkout testmiljø,
mens `FakePaymentGateway` kun bruges i automatiske tests og offline demo. Gatewayvalget valideres
ved opstart, og test-/fake-status gemmes særskilt og vises konsekvent. Ingen rigtige penge.
Nets Checkout oprettes i backend, og brugerens kortdata indtastes kun på Nets' hostede side.
Webhookets `Authorization` sammenlignes i konstant tid med den konfigurerede webhookhemmelighed
før behandling; payload er kun et signal. Webhook og retur starter samme idempotente
backendverificering. Unik lokal betaling, Nets `Idempotency-Key` på charge,
rækkelås/transaktion og statusmaskine
beskytter mod gentagelse. Nets reservation alene er ikke bekræftelse: backend verificerer Nets-
betalings-ID, lokal ordre-reference, DKK-valuta, beløb og fuldt trukket `chargedAmount` før
`confirmed`. Frokostpriserne gemmes i øre inkl. moms; Nexi-ordren sender 25 % moms opdelt i hele
øre, så nettobeløb + moms svarer præcist til serverens bruttobeløb. `pending` betyder afventende; `failed` med
`failureReason` skelner `declined`, `cancelled`, `expired` og `amount_mismatch`. Timeout eller
ukendt gatewayresultat forbliver `pending`; returdata bestemmer aldrig udfald. API-secret og
webhookhemmelighed læses alene fra backendens miljø/secrets, logs redigerer dem, og de sendes
aldrig til appen. Create-payment timeout må ikke genforsøges ukritisk; afstem først mod Nets.
Charge-genforsøg bruger samme idempotency key.

## Backendens lag og datagrænser

Express API/routes håndterer HTTP, autentificering, rollepolitik og request/response-validering;
servicelaget ejer pris-, køb-, betalings- og gæstetype-regler; dataadgangslaget ejer SQL og
transaktioner. Services afhænger af `PaymentGateway` og importadaptere gennem interfaces
(Dependency Inversion). Central fejlhåndtering giver ensartede REST-fejl, og struktureret logging
redigerer adgangskoder, tokens, cookies, betalingsnøgler og kortdata. Betaling og frokostkøb
skrives atomisk med databaseconstraints, foreign keys og migrations. API-kontrakten er OpenAPI og
Swagger UI; den er eneste frontend/backend kontrakt. Fælles forretningslogik må ikke være afhængig
af Expo-platformen. PostgreSQL indeholder normaliserede kernedata og separat `reporting`-schema;
historiske kassedata bevares med kildeangivelse adskilt fra appens testdata. Tableau anvender en
read-only rolle og fælles rapporteringsviews, som fase 2 udvider.

## Teststatus og sporbarhed

Alle testforløb nedenfor er **planlagte**; ingen tests er gennemført eller verificeret for den nye
implementering. Planlagte unit tests dækker services, validering, statusmaskine og idempotens;
integrationstests dækker PostgreSQL-transaktioner, auth/roller og gateway-adapters; kontrakttests
validerer OpenAPI mod Express; FakePaymentGateway dækker online/offline testflows. Et dokumenteret
Nets-testkortforløb dækker godkendt og afvist testkort samt backendverificering. Platformstests
dækker login/session, betalingens app-resume/return på web/PWA, iOS og Android når miljøet tillader,
PWA via Docker og fysisk telefon via HTTPS. k6 måler API-statusopslag p95 < 2 s ved mindst 22
transaktioner/min; Nets-latency rapporteres separat, da gatewayens svartid ikke indgår i målet
for vores eget API. Tableau read-only, migrationer, testdata og importafstemning verificeres i
separate integrationstests.

Unit- og integrationstests omfatter også inputvalidering, RBAC (401/403), central fejlhåndtering,
transaktioner, migrationer, import-idempotens, rapporteringsvisninger og Tableau-brugerens
read-only-begrænsning.

Sporbarhed: FR-033–FR-038 og SC-010–SC-015 dækkes af multiplatform-, login-, retur-, PWA-,
secrets- og scopebeslutninger ovenfor; betalingsstatus og sikkerhed knyttes til FR-008–FR-012,
FR-020 og SC-002–SC-005. Forretningskrav FR-001–FR-032 og SC-001–SC-009 bevares fra specifikationen.

## Uafklarede forhold og nødvendige opfølgninger

- Afklaret i dette review: webcookie/CSRF og native bearer-kontrakt; statusmodel; separat
  `paymentGateway`; `auth_sessions`; ordrestatus adskilt fra paymentStatus. Kontrakt- og
  datamodelændringer er nu afstemt, men skal senere valideres med OpenAPI-/migrationstests.
- Nets dokumenterer testhost, Hosted Payment Page, API-secret, testkort, GET-verificering,
  charge-idempotens og webhookkrav. Uafklaret indtil testkonto: konkret merchant API-key,
  registreret HTTPS-return URL, webhook-authorisation og eventabonnement, wallet-aktivering samt
  om vores konto-/checkoutopsætning kan bruge det ønskede native app-link-forløb.
- Webhooks kræver offentlig HTTPS under reel Nets-test. Til fysisk telefon/PWA-demo vælges en
  virksomhedsgodkendt HTTPS-forwarding løsning; den skal konfigureres og prøves på demo-netværket.
  EAS profiler og app-identifikatorer er forberedelse, ikke native build-/storeleverance.
- Statusmapper er fastlagt: `pending` ved reservation/timeout/ukendt udfald; `confirmed` først
  efter verificeret charge; `failed` med årsagsenum. Bekræft, at gateways testkontoens faktiske
  afvisnings-/annulleringshændelser kan skelnes ved integration.
- Tasks skal oprettes efter planreview med særskilte tasks for fælles klient/platform-adapters,
  web/native auth, Nets og fake gateways, sikre returlinks/lifecycle, Compose/PWA/HTTPS, EAS-klargøring,
  observability, testlag og import/Tableau. Fase 1 ejer implementeringen af fælles kerne.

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

frontend/                        # Expo Router + React Native Web (PWA), iOS og Android
├── app.config.ts                # platform/env config; bundle/package identifiers
├── eas.json                     # development/preview/production buildprofiler
├── app/
│   ├── login.tsx, register.tsx
│   ├── (guest)/                 # forside, frokost, betaling, betalingsskærm, mine køb, profil
│   ├── (staff)/                 # tom i fase 1; takeaway i fase 2
│   └── (admin)/                 # stamdata, priser, lejere, gæstetyper
└── src/
    ├── api/                     # klient fra OpenAPI; platformconfigureret base URL
    ├── platform/                # authStorage, apiConfig, paymentReturn adapters
    ├── auth/                    # fælles session/use cases, platformstorage bag adapter
    └── components/              # fælles React Native UI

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
2. **Trin 2**: vælg betalingsmetode og tryk "Betal". I Nets-konfigurationen opretter
   `NetsGateway` betalingen hos Nets; i fake-konfigurationen svarer `FakePaymentGateway` med en
   udtrykkeligt simuleret status uden ekstern Nets-betaling. `POST /api/lunch/purchases
   {outletId, productId, method}` validerer, slår prisen op ud fra den bekræftede gæstetype og
   opretter `payments` (`pending`, `purpose = 'lunch'`) og `lunch_purchases` i én transaktion.
   `PaymentService.start()` opretter betalingen hos Nets (`POST /v1/payments`) med beløb i øre,
   reference (`lunch_purchases.id`), Hosted Payment Page, HTTPS-retur-URL og webhook og returnerer
   `checkoutUrl`. Gateway er eksplicit `nets_test` eller `fake` i API og database.
   Hvis gæsten allerede har en `pending` frokostbetaling fra de sidste 15 minutter, genbruges den
   i stedet for at oprette en ny, så gæsten ikke trækkes to gange ved et nyt forsøg.
3. **Trin 3**: gæsten godkender eller annullerer på Nets' side og sendes tilbage til en fast,
   registreret HTTPS-rute. Universal/App Link åbner Expo Router på native; PWA håndterer webretur.
   Retur indeholder alene purchase-id; ingen token eller vilkårlig redirect.
4. Både tilbagevenden (`POST /api/lunch/purchases/{id}/verify`) og webhooket
   (`POST /api/payments/webhooks/nets`) kalder `PaymentService.verify(paymentId)`, som:
   - låser betalingen (`SELECT … FOR UPDATE`) og returnerer straks, hvis den er `confirmed`
   - henter betalingen hos Nets og tjekker reference og `reservedAmount`; reservationen er stadig
     `pending`
   - trækker beløbet (`POST /v1/payments/{id}/charges` med stabil `Idempotency-Key = payment.id`)
   - bekræfter først efter server-side statusopslag viser korrekt reference og `chargedAmount`
     lig det forventede beløb
   - sætter betalingen `confirmed` og kalder `onConfirmed`-hooket for `purpose = 'lunch'` i
     samme transaktion
5. Appen poller kun vores `GET /api/lunch/purchases/{id}` med begrænset/backoff interval og viser
   "Betalingen afventer bekræftelse". Når status er `confirmed`, åbnes betalingsskærmen
   automatisk.
6. Gæstevisning: `pending` = “Betalingen afventer bekræftelse”; `confirmed` = “Betalt”;
   `failed/declined` = “Betalingen blev afvist”; `failed/cancelled` = “Betalingen blev annulleret”;
   `failed/expired` = “Betalingslinket er udløbet”. Afvist/annulleret hos Nets → `failed` med
   `failure_reason` (`declined`/`cancelled`),
   og gæsten ser en dansk besked med næste skridt. Intet svar inden for 10 s → forbliver
   `pending`. Et job i API-processen kører hvert 5. minut og annullerer `pending` betalinger
ældre end 15 minutter hos Nets; sæt kun `failure_reason = 'expired'`, når Nets har bekræftet
annullering/udløb. Ved ukendt svar forbliver betalingen `pending` til afstemning.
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

- Registrering starter som ekstern. Ved intern registrering vælges en arbejdsmail; hvis den
  godkendes mod et aktivt domæne i `lessee_domains`, sendes linket automatisk. Hvis ingen separat
  arbejdsmail gives, genbruges loginmailen. Registrering med et ukendt domæne afvises med 422.
- `PATCH /api/me` ændrer kun `declaredGuestType`; serveren bestemmer fortsat
  `confirmed_guest_type` og prisen. Status er ekstern, afventer bekræftelse eller bekræftet intern.
- `POST /api/me/guest-type/email-verification {email}` validerer domænet og gensender et link.
  Gensendelse begrænses til ét forsøg pr. minut og højst fem pr. time pr. konto. Tokens er 256-bit,
  gemmes som SHA-256-hash, udløber efter 24 timer og er enkeltbrug. Bekræftelse kræver ikke en
  eksisterende appsession; tokenet er bundet til brugeren og kan bruges på en anden enhed.
  Appen viser først en bekræftelsesknap efter GET af link-siden, så mail-scannere ikke bekræfter
  automatisk. Test- og demomails fanges i Mailpit (`http://localhost:8025`).
- `POST /api/admin/users/{id}/guest-type {confirmedGuestType}` lader admin bekræfte eller fjerne;
  adminoverskrivning invaliderer ventende mailtokens.

## Nexi Checkout-testmiljø

- Gateway vælges med `PAYMENT_GATEWAY=fake|nets_test`; standard er Fake. Nets bruger kun
  `https://test.api.dibspayment.eu`. `NETS_API_SECRET` og `NETS_WEBHOOK_AUTH` findes kun i
  backendens miljø. `NETS_CHECKOUT_KEY` er ikke brugt af HostedPaymentPage; den er alene relevant
  for embedded Checkout.js og må ikke sendes til klienten i denne integration.
- `PUBLIC_WEB_URL` og `WEB_ORIGIN` skal være identiske HTTPS-adresser ved Nets-test. Samme base
  danner return-, terms- og webhook-URL. Hosted Payment Page håndterer kortdata hos Nexi. Webhook
  skal være HTTPS og har separat tilfældig 8–64 tegn alfanumerisk Authorization-værdi.
- Lokal HTTP fortsætter med Fake. Til manuel Nets-demo bruges en midlertidig HTTPS-tunnel til
  `127.0.0.1:8081`; lokal demo bruger `8080`, som aldrig må eksponeres via tunnelen. På tunnelporten
  afviser Nginx admin-API og Swagger, mens API'et blokerer demokonti og begrænser auth-forsøg.
  API, DB og Mailpit er ikke offentlige. Rate limits ligger i hukommelsen på én API-instans.
- Nets-kortbetaling er ikke verificeret, før en faktisk sandbox-betaling og statusforløbene er
  afprøvet. Nexi Checkout Key bruges ikke i denne HostedPaymentPage-arkitektur.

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

## Afvigelsesstyring

Implementeringen er ikke startet. Eventuelle senere afvigelser skal begrundes og spores i Tasks
og dokumentation; planens teststatus opdateres først, når der foreligger dokumenteret evidens.

## Lokal Nexi-demo, 10. december 2026

Fase 1 anvender indlejret Nets test-checkout på `localhost:8080` med offentlig Checkout Key og Secret Key kun på serveren. Webhooks er valgfrie ved HTTPS, og serveren kontrollerer altid Nets-status, reference, DKK og beløb før bekræftelse. Fake forbliver alternativ. Tidligere tekst om tvungen hosted checkout og HTTPS-tunnel erstattes af denne beslutning. Brugeren har rapporteret en vellykket sandbox-betaling; billetændringerne skal gentestes med Nets.

## Opdatering 10. december 2026: automatisk gæstetype og visuel billet

Backend bestemmer registreringens gæstetype fra aktive lejerdomæner og sender verificeringsmail, når relevant. Købspris følger bekræftet type. `confirmed_at + 10 minutter` beregnes i databasen; receipt udstedes kun indtil da, og historikken bevares efter udløb. Nedtælling og progressbar afspejler backendens tidsstempler. De 10 minutter er en designantagelse til virksomhedsafklaring og beviser ikke afhentning. Tidligere tekst om klokkeslæt og gyldighed hele betalingsdagen erstattes af denne beslutning.

## Feedback 10. december 2026 – ændret frokostflow

Behold betalingsmodul og serververificering. Udvid frokostkøb med optalt intern/ekstern mængde og prissnapshot, én transaktion og serverfastsat udløb ved salgsstedets lukketid i Europe/Copenhagen. Migrationen bevarer gamle køb og bruger deres oprindelige ti minutters udløb. Nye køb efter lukning afvises. Historiske prislinjer i rapporteringen kan skelne mellem portioner og transaktioner. Ved reservation efter lukketid foretages ikke nyt træk; allerede trukne betalinger skal stadig registreres. Links til eksisterende menuer åbnes eksternt. Kayīs/Madboderne bruger foreløbigt HUB-tiden og skal afklares.

## Forudbestilling – fase 1

Én eksisterende `payments`- og `lunch_purchases`-række repræsenterer ordren; `lunch_tickets` indeholder en separat dateret prissnapshot og gyldighed for hver frokost. Kun bekræftede betalinger giver billetadgang. Serveren kontrollerer hverdage, konfigurerede lukkedage og i dag plus syv kalenderdage i Europe/Copenhagen. Dagens køb kan gennemføres fra lokal midnat til lukketid; billetten aktiveres efter betalingsverificering og fra midnat på den valgte frokostdato. Genbrug af bestillingsnøgle returnerer samme betalingsforsøg. Historiske køb uden billetter vises fortsat som tidligere. Weekender, ens gæsteantal pr. dato og foreløbig åbning kl. 11 er designantagelser; syv dages forudbestilling er et virksomhedskrav.

Billetaktivering fra lokal midnat er vores fortolkning af ønsket om heldagsgyldighed. Køkkenets åbningstid angiver fortsat serveringens start.
