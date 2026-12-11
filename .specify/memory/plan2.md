# Implementation Plan: Fase 2 – Takeaway med forudbetaling og afhentningstidspunkt

**Branch**: `jazmin-implementation` | **Date**: 2026-12-08 | **Spec**: [spec2.md](./spec2.md)

**Input**: Feature specification from `.specify/memory/spec2.md`

**Constitution**: 2.1.0, lokalt godkendt som arbejdsgrundlag for den selvstændige implementering på `jazmin-implementation`; dette er ikke gruppens godkendelse.

## Summary

Gæsten bestiller et antal portioner af dagens ret i en valgt HUB til et afhentningstidspunkt og betaler med Nets/Nexi
testkort gennem den fælles betalingsintegration fra fase 1. Apple Pay og MobilePay er fremtidige
muligheder betinget af udbyderens understøttelse og virksomhedens aftaler; eventuel simulation
klassificeres særskilt. Backenden opretter
bestillingen med en serverberegnet pris, starter betalingen hos Nets og markerer først
bestillingen som betalt, når den selv har hentet betalingens status hos Nets og fundet det
rigtige beløb. Betaling og bestilling opdateres i én databasetransaktion, og en unik
gateway-reference sikrer, at gentagne bekræftelser giver én betaling og én bestilling.
Køkkenet ser kun betalte bestillinger i en oversigt, der henter nye data hvert 10. sekund, og
får en produktionsliste med antal pr. ret. Personalet markerer bestillinger som klar og
udleveret; et baggrundsjob sætter ikke hentede bestillinger til "Ikke afhentet". Takeaway
indgår i det samme læsbare view til Tableau som frokost, og importen af kassedata markerer de
historiske takeaway-linjer.

**Forhold til fase 1:** Fase 1-spec'en (`.specify/memory/spec.md`) følger Constitution 2.1.0 som lokalt godkendt arbejdsgrundlag:
gæsten betaler via Nets og viser en digital betalingsskærm ved buffeten. QR-scanning og
registrering af den faktiske udlevering er en mulig senere udvidelse, som beskrives i TO-BE,
og ligger uden for prototypen (constitution "Afgrænsning"). Hverken fase 1 eller fase 2 bygger
derfor QR-scanning. Takeaway genbruger fase 1's profil, gæstetype, stamdata, betalingsadapter
og dataimport. Fase 1 ejer den fælles kerne ([plan.md](./plan.md), afsnittet "Fælles kerne og
fase 2"), og den bygges kun dér. [tasks2.md](./tasks2.md) henviser til fase 1's [Kerne]-tasks i
stedet for at bygge dem igen, og takeaway-kontrakten udvider `openapi-core.yaml` uden at
definere dens paths igen. Fase 2's migrationer nummereres efter fase 1's (004 og 005).

## Technical Context

**Language/Version**: Node.js 22 LTS og JavaScript i Express-backenden; TypeScript i React Native/Expo-frontenden

**Primary Dependencies**: Express 5, `pg`, `node-pg-migrate`, `zod` (validering),
`swagger-ui-express` + `yaml` (OpenAPI), `jsonwebtoken` + `bcrypt` (login), `pino` (logning);
Expo SDK med Expo Router og React Native Web (PWA)

**Storage**: PostgreSQL 17

**Testing**: Vitest + Supertest, API-kontrakttests og PostgreSQL-testdatabase i Docker;
`FakePaymentGateway` til automatiske/offline tests; Nets/Nexi testkort; k6. Alle fase 2 tests er
planlagt og endnu ikke verificeret i den nye implementering.

**Target Platform**: Samme Expo-kodebase til web/PWA, iOS og Android; Docker Compose-PWA er
eksamensdemoen. Native builds og distribution er fremtidig klargøring.

**Project Type**: Webapplikation (frontend + REST API + database)

**Performance Goals**: Opslag af bestillinger og betalingsstatus < 2 s (p95) ved mindst
22 transaktioner i minuttet (C4, SC-005); ny betalt bestilling synlig i køkkenet < 30 s (SC-003)

**Constraints**: Ingen kortdata på egen server; ingen rigtige penge eller appbutikspublicering;
Nets/Nexi testmiljø og særskilt `FakePaymentGateway`; beløb i øre; UTC i
databasen og dansk tid i brugerfladen; danske tekster og engelske navne i kode

**Scale/Scope**: Ca. 51 takeaway-stk. pr. dag fordelt på 3 HUB'er og ca. 23 bestillinger pr.
dag (historiske KD-TA); én dagens ret pr. HUB og dag; 3 roller

## Constitution Check

*Designvurdering mod Constitution 2.1.0, lokalt godkendt som arbejdsgrundlag; punkterne er planlagte og endnu ikke verificerede.*

| # | Princip | Hvordan planen overholder det | Status |
|---|---|---|---|
| 1 | Sporbarhed | Planlagte tasks skal henvise til fase 2 FR-001–FR-036, SC-001–SC-015 og kilder; ingen funktioner uden for specifikationen. | Planlagt; ikke verificeret |
| 2 | Betaling verificeres af gatewayen | Takeaway genbruger `PaymentService`; gateway er eksplicit `nets_test` eller `fake`. Backend matcher reference og beløb og bekræfter først efter verificeret charge; retur/webhook er kun signal. `pending`/`confirmed`/`failed` + fælles `failureReason` styrer betaling; køkkenet viser kun bekræftede ordrebetalinger. | Planlagt; ikke verificeret |
| 3 | Digital betalingsbekræftelse | Ordrebekræftelsen viser "Testbetaling", ordrenummer, dato og salgssted. Ingen scanning ved afhentning. Dagens visuelle udtryk fra fase 1 genbruges på ordrebekræftelsen. | Planlagt; ikke verificeret |
| 4 | Hurtigt og enkelt | Højst 4 trin (FR-007); første ledige tidspunkt forvalgt. Danske fejlbeskeder med næste skridt. k6-scenarie med 22+ tx/min, p95 < 2 s, beskrevet i [research.md](../research.md#r7). | Planlagt; ikke verificeret |
| 5 | Data og priser | Pris beregnes i `takeaway.service` ud fra bekræftet gæstetype; `price`/`guestType` i request afvises af zod-skemaet (`strict()`). `timestamptz` i UTC, visning med `Europe/Copenhagen`. Felterne `source` og `is_test` på hver bestilling. Read-only view til Tableau. | Planlagt; ikke verificeret |
| 6 | Tableau og før/efter | Takeaway kommer med i `reporting.v_sales` med `sales_type = 'takeaway'`. Importen afstemmer takeaway i september: 1.128 stk., 45.100 kr. (SC-007). Dashboardets fire visninger ændres ikke. | Planlagt; ikke verificeret |
| 7 | Sikkerhed og roller | Roller `guest`, `staff`, `admin`; 401/403 via fælles middleware; staff ser kun egne salgssteder (`staff_outlets`). Kun Nets' hostede betalingsside; ingen kortdata. Tabel over kort, Apple Pay og MobilePay i [research.md](../research.md#r2). | Planlagt; ikke verificeret |
| 8 | Lagdelt arkitektur | Expo-PWA → Express REST API → PostgreSQL. Seks selvstændige moduler som princip 8 kræver: `users`, `locations` (HUB'er og salgssteder), `catalog` (produkter og priser), `payments`, `takeaway` og `import`. Modulet `takeaway` har egne routes/services og bruger `payments` gennem `PaymentService`; ingen egen betalingsløsning. Kontrakt i [contracts/openapi-takeaway.yaml](./contracts/openapi-takeaway.yaml), flettes ind i `backend/openapi.yaml`. Fase 3 kan tilføjes som nye moduler. | Planlagt; ikke verificeret |
| 9 | Dataintegritet | 3NF-tabeller med PK/FK (se [data-model.md](../data-model.md)); beløb `integer` i øre; betaling + bestilling i én transaktion; versionerede migrationer. Eneste bevidste denormalisering: pris pr. linje og gæstetype kopieres til bestillingen, fordi en betalt bestilling ikke må ændres af senere prisændringer (FR-023). | Planlagt; ikke verificeret |
| 10 | Drift med én kommando | Ingen nye services; takeaway kører i `api`. Seed udvides med takeaway-retter, afhentningsopsætning og en personalekonto pr. HUB. Timeout på 10 s mod Nets og `statement_timeout` på 5 s / forbindelsestimeout på 3 s mod databasen; manglende svar fra Nets eller databasen giver `pending_payment` og en rullet-tilbage transaktion, aldrig `paid`. Fejl i betaling og bestilling logges med tidspunkt, `paymentId` og `orderId`. k6 er et engangsjob i profilen `load` og ikke en driftsservice, så kravet om healthchecks gælder `web`, `api` og `db`. | Planlagt; ikke verificeret |
| 11 | Test | Automatiske tests for verificering, afvist/annulleret/afventende, manglende svar fra Nets og fra databasen, sen bekræftelse af en udløbet bestilling, gentagne og samtidige bekræftelser (én bestilling), pris/gæstetype fra klient, 401/403 og takeaway i importen. | Planlagt; ikke verificeret |
| 12 | Multiplatform (princip 12) | Takeaway genbruger fælles Expo-platformslag, autentificering, API-klient og betalingsretur fra fase 1. | Planlagt; ikke verificeret |
| 13 | AI og ejerskab | Promptlog og forklarbar kode indgår i senere udviklingsarbejde; Spec Kit-filer holdes synkroniserede. | Planlagt; ikke verificeret |

**Status**: Dette er et designforslag for en selvstændig implementering fra bunden. Ingen
arkitekturvalg, acceptkriterier eller testforløb er gennemført eller verificeret endnu. Fase 2
forudsætter, at fase 1's fælles kerne er implementeret og godkendt først.

**Re-check efter design**: Datamodellen og kontrakten ændrer ikke vurderingen. Ingen kendte
afvigelser; udeståender og konflikter står i afsnittet nedenfor.

**Forbehold**: Constitution 2.1.0 er godkendt lokalt til denne selvstændige implementering, men
ikke på vegne af gruppen. Planens arkitekturvalg og acceptkriterier er fortsat ikke implementeret
eller verificeret. Nets-testkonto, registrerede HTTPS-adresser og native build-miljø er eksterne
afhængigheder og må ikke beskrives som verificerede, før konkrete testresultater foreligger.

## Fase 2: genbrug af fælles kerne

Takeaway er et modul i den samme Node.js/Express-backend og React Native/Expo-app. Det genbruger
fase 1's `PaymentService`, `PaymentGateway` (`nets_test`/FakePaymentGateway), auth/session-lag
(web HttpOnly-cookie + CSRF; native SecureStore bearer), platformspecifikke storage- og
linking-adapters, API-klient, konfiguration, databaseforbindelse,
fejlhåndtering, logging og `reporting`-grundlag. Takeaway må ikke oprette parallel login-, gateway-,
API-klient- eller platformfunktionalitet. Takeaway-specifik validering/pris, bestilling, slots,
køkkenoversigt, afhentningsstatus og rapporteringsfelter afgrænses til `takeaway`-modulet.

På web bruger autentificerede læsekald den sikre HttpOnly/Secure/SameSite-sessioncookie; CSRF-
token og valideret Origin kræves ved state-changing cookie-kald. Native bruger bearer-token fra
OS-beskyttet SecureStore og sender ikke CSRF-token. OpenAPI angiver cookie+CSRF og bearer som
alternative sikkerhedsformer for mutationer; læsekald har cookie eller bearer uden CSRF.
Fælles middleware bevarer rollebaseret 401/403-adgangskontrol for gæst, personale og admin.

Tilbagevenden efter ekstern checkout følger samme web/iOS/Android-mekanisme som frokost: appens
deep link eller browserretur genoptager en ventende ordre, hvorefter backend verificerer gatewayens
status, beløb og reference. Appen viser kun bekræftet status efter backendens resultat. Personalets
køkkenoversigt er responsiv og skal fungere på tablet; polling/refresh ændrer ikke kravene om, at
kun verificerede betalte ordrer vises. Tableau læser fælles rapporteringsdata med `sales_type`
for frokost og takeaway og har kun read-only adgang.

## Teststatus, sporbarhed og opfølgninger

Alle tests er **planlagte og endnu ikke verificerede** for den selvstændige implementering.
Unit/integration/API-contract tests dækker takeaway-regler, afhentningsslots, roller, fælles
payment service og idempotens. FakePaymentGateway dækker automatiserede og offline forløb;
separat Nets testkort dokumenteres efter fase 1's protokol. PWA/Docker og køkkenoversigt testes på
tablet; native return-/compatibility-tests køres hvis buildmiljøet tillader det. k6 måler API'ets
egne svartider og opdateringskravet i spec, ikke Nets' svartid som om den var vores API.

Sporbarhed: Fase 2's FR-001–FR-032 og SC-001–SC-008 bevares, og FR-033–FR-036 samt SC-009–SC-015
bindes til genbrug af fase 1's auth, platformkonfiguration, sikre betalingstilbagevenden, PWA-demo,
test/fake-klassifikation og afgrænsning mod rigtige penge/appbutikker. Nye tasks skal henvise til
specifikke FR/SC og til de fase 1 tasks, der leverer fælles kerne.

Afklaret i dette review: fælles authtransport, paymentStatus vs ordrestatus, failureReason og gateway-
klassifikation. Fase 2 OpenAPI og datamodel er afstemt. Resterende forhold er Nets-testkontoens
merchantnøgle, return URL/webhookregistrering/eventvalg og aktiverede wallet-metoder; se
[research-fase1.md](../research-fase1.md). `quickstart2.md` skal vise Docker/PWA, tablet-, HTTPS-
og betalingsreturflow uden at påstå, at det er gennemført.
Efter Plan-review skal `tasks2.md` planlægge takeaway-menu/slot/ordre, fælles betalingsgenbrug,
tablet-køkkenoversigt, state transitions, Tableau/import og fase 1 afhængigheder uden dublering.

## Project Structure

### Documentation (this feature)

```text
.specify/
├── research.md          # Phase 0
├── data-model.md        # Phase 1
├── quickstart2.md       # Phase 1
└── memory/
    ├── constitution.md
    ├── spec.md          # fase 1
    ├── spec2.md         # fase 2 (takeaway)
    ├── plan2.md         # denne fil
    ├── contracts/
    │   └── openapi-takeaway.yaml
    └── tasks2.md        # /speckit-tasks
```

### Source Code (repository root)

```text
docker-compose.yml               # web (PWA), api, db med healthchecks; k6 som engangsjob (profil "load")
.env.example

backend/
├── openapi.yaml                 # samlet kontrakt (takeaway-delen fra contracts/)
├── migrations/                  # node-pg-migrate, versioneret i git
├── seed/                        # testdata (C10)
├── src/
│   ├── app.js                   # Express, Swagger UI på /api/docs
│   ├── server.js
│   ├── config.js                # miljøvariabler pr. miljø
│   ├── db/                      # pool, withTransaction()
│   ├── middleware/              # auth (401/403), validate (zod), errors
│   ├── adapters/
│   │   ├── payment-gateway/     # PaymentGateway-interface, NetsGateway, FakePaymentGateway
│   │   └── pos/                 # PosImportAdapter (eksportfiler)
│   ├── modules/
│   │   ├── users/               # profil, login, gæstetype
│   │   ├── locations/           # hubs, outlets (HUB og salgssted er separate entiteter)
│   │   ├── catalog/             # products, prices
│   │   ├── payments/            # PaymentService, webhook
│   │   ├── takeaway/            # routes, service, slots, order-number, job for "Ikke afhentet"
│   │   └── import/              # historiske kassedata
│   └── lib/                     # time (UTC/dansk tid), money (øre)
└── tests/
    ├── unit/
    ├── integration/
    └── contract/

frontend/                        # Expo (React Native Web, PWA)
├── app/
│   ├── (guest)/takeaway/        # menu, kurv, tidspunkt, betaling, bekræftelse, mine bestillinger
│   ├── (staff)/takeaway/        # oversigt, produktionsliste
│   └── (admin)/                 # stamdata inkl. takeaway-retter og afhentningsopsætning
├── src/api/                     # klient genereret ud fra openapi.yaml
└── src/components/

load/
└── k6/takeaway.js
```

**Structure Decision**: Webapplikation med `backend/` og `frontend/` som constitution princip 8
og de teknologiske rammer beskriver. Takeaway er ét modul i `backend/src/modules/takeaway` og én
route-gruppe i frontenden, så fase 3 kan tilføjes som nye moduler ved siden af. Gæsten vælger
afhentningssted ud fra `GET /api/takeaway/outlets`, som kun viser salgssteder med
afhentningsopsætning.

## Betalingsflow (takeaway)

1. `POST /api/takeaway/orders` validerer retter, salgssted og tidspunkt, beregner prisen og
   opretter bestilling + linjer (`pending_payment`) og en betaling (`pending`) i én transaktion.
2. `PaymentService.start()` opretter betalingen via `nets_test` (`POST /v1/payments`) med beløb,
   ordrereference og indlejret Nets test-checkout; webhook er valgfrit ved HTTPS; Fake giver et tydeligt
   simuleret forløb uden Nets-kald.
3. Gæsten betaler med testkort på Nets' hostede side og returnerer sikkert til appen. Wallets er
   ikke en fase 2 betalingsleverance; senere understøttelse afhænger af udbyder og aftaler.
4. Både Universal/App Link eller webretur (`POST /api/takeaway/orders/{id}/verify`) og webhooket
   (`POST /api/payments/webhooks/nets`) kalder `PaymentService.verify(paymentId)`, som:
   - låser betalingen (`SELECT … FOR UPDATE`), returnerer straks, hvis den allerede er `confirmed`
   - henter betalingen hos Nets og tjekker reference og reserveret beløb; dette er stadig pending
   - trækker beløbet (`POST /v1/payments/{id}/charges` med `Idempotency-Key`)
   - henter/validerer fuldt `chargedAmount` lig med forventet beløb, hvorefter betaling `confirmed`
     og bestilling `paid` sættes i samme transaktion
5. Verificeret afvist/annulleret → `failed` med `declined`/`cancelled`; verificeret udløb → `expired`; intet
   svar eller ukendt charge-result inden for 10 s → forbliver `pending`, og
   gæsten ser "Betalingen afventer bekræftelse". Fase 1's job for afventende betalinger
   annullerer `pending` betalinger, der er ældre end 15 minutter; kun bekræftet annullering/udløb
   sætter betalingen `failed/expired` og kalder `onPaymentFailed()`. Ukendt svar forbliver pending.
6. Sen bekræftelse: Hvis `verify()` finder en reserveret eller trukket betaling hos Nets, men
   bestillingen allerede er `failed` (fx annulleret af jobbet), sætter den ikke bestillingen til
   `paid`. Den annullerer reservationen (`POST /v1/payments/{id}/cancels`) eller refunderer et
   trukket beløb, sætter betalingen `failed` og logger hændelsen. Gæsten ser "Bestillingen blev
   ikke gennemført, og beløbet er frigivet". Så kan en gæst aldrig blive trukket uden en
   bestilling.
7. Hvis databasen ikke svarer inden for timeouten, rulles transaktionen tilbage, og
   betalingen forbliver `pending` hos os; næste `verify()` (fra webhook, tilbagevenden eller job)
   gør arbejdet færdigt.

## Complexity Tracking

Ingen overtrædelser.

## Afvigelsesstyring

Implementeringen er ikke startet. Eventuelle senere afvigelser skal begrundes og spores i Tasks
og dokumentation; planens teststatus opdateres først, når der foreligger dokumenteret evidens.

## Opdatering efter virksomhedsafklaring 10. december 2026

Fase 2 planlægges med dagens ret i kantinen i hver af HUB1–3, antal portioner og valg af afhentningsdag/-tidspunkt. Én ordresnapshot gemmer ret, pris og antal, så senere menu- og prisændringer ikke ændrer betalte ordrer. Køkkenet ser kun betalte ordrer og summer pr. HUB, dag og tidspunkt. Fase 1-betaling genbruges. Pris, frister og menuindhold er antagelser til afklaring; intern betaling for eksterne er et åbent spørgsmål. Tidligere beskrivelser af katalog, flere forskellige retter i én ordre og afhentning uden for kantinen udgår, mens øvrige rolle-, status- og rapporteringskrav bevares.

## Lokal POC efter feedback 10. december 2026

Én konfigurerbar fiktiv demonstrationsret pr. HUB gemmes i `takeaway_settings`; hver betalt bestilling gemmer selvstændigt ret, pris, antal, betaling og afhentningstid. `takeaway_orders` knytter ordren til en genbrugt payment med `purpose=takeaway`; ordre og betalingsopdatering sker transaktionelt efter serververificering. Personale afgrænses af eksisterende rolle og HUB-tilknytning. Migration 006 er additiv og bevarer historiske frokostdata. Fiktive testpriser, tider og frister er ikke bekræftet af virksomheden.

### Frokost og takeaway i én betaling

Den eksisterende frokostbetaling kan dele betalings-id med én takeaway-ordre. Pris og afhentningstid valideres i samme databasetransaktion som frokostens snapshot. Betalingsverificering markerer takeaway betalt i samme transaktion som betalingen. Frokostbilletter udstedes via eksisterende statuskontrol. Rapporteringsviewet for takeaway holdes adskilt fra frokostens portionslinjer, mens payments er den samlede transaktion.

### Visuel opdatering

En fælles Expo/React Native-baggrund bruges af aktive frokostbilletter og aktive takeaway-ordrer. Serveren leverer visualStatus og tema for afhentningsdatoen; klienten genkontrollerer status løbende og viser ingen aktiv bekræftelse ved forbindelsesfejl. Fælles komponent vælger afhentningsdato og derefter tidspunkt.
