# Prompt: Implementering af fase 1 og fase 2 (`/speckit.implement`)

- **Dato:** 2026-12-08
- **Værktøj:** Claude Code med Spec Kit (`/speckit-implement`), kørt fra et Claude-projekt
- **Formål:** At bygge den fælles kerne, takeaway (fase 2) og frokostbetalingen (fase 1) ud fra
  `tasks.md` og `tasks2.md`, med TDD, tests og Docker-builds undervejs.

## Prompt (sammenfattet)

> Kør /speckit.implement. Tjek git status og commit plan/tasks lokalt; spørg før push. Byg [Kerne]
> først, derefter takeaway-MVP (bestilling og køkkenoversigt, mål 11/12) og så resten af fase 1 og 2.
> Stack efter constitution: Expo PWA → Node/Express med OpenAPI/Swagger → PostgreSQL i Docker
> Compose, 3-lagsarkitektur. Kort via Nets testmiljø, MobilePay kun hvis testkontoen understøtter
> det, Apple Pay simuleret; ingen wallet/saldo og ingen QR-scanner. Tag den tid, det tager, og tjek
> alt: følg TDD, kør tests og docker compose builds undervejs, markér tasks som færdige og verificér
> mod constitution. /speckit.converge er næste skridt. Gem de vigtigste prompts i docs/prompts/.

## Resultat

- Backend (Node 22, Express 5, PostgreSQL 17): moduler for brugere, HUB'er/salgssteder, katalog og
  priser, betalinger (Nets-adapter og testgateway bag samme interface), frokost, takeaway og import.
  Migrationer 001–005, seed med testdata, OpenAPI 3.1 med Swagger UI på `/api/docs`.
- 221 backend-tests (unit, integration, kontrakt) og 15 frontend-logiktests, alle grønne. Lint og
  Prettier rene. Afstemning mod de rigtige kassedata: september 25.458 frokoster (81.367.550 øre),
  oktober 23.558 frokoster og 1.128 takeaway-retter (4.510.000 øre) i september.
- Frontend (Expo SDK 58, React Native Web) som PWA bag nginx, der også videresender `/api`.
  Frokost-, takeaway-, køkken-, profil- og administrationssider. Frokost og takeaway er gennemført i
  browseren med testgatewayen: betalingsskærm med "Testbetaling", ur og dagens mønster; køkkenet ser
  bestillingen, "Klar" og "Udleveret" virker, og pollingen giver 304 når intet er ændret.
- k6-belastningstest for frokost og takeaway (`docs/test/`), README og Tableau-vejledning.

## TDD i praksis

Takeaway, frokost, rapportering af takeaway og frontendens logik (kurv, tider, polling) blev skrevet
test først: testene blev kørt og fejlede (rød), før koden blev skrevet (grøn). For dele af den fælles
kerne (konfiguration, middleware, betalingsservicen) blev tests og kode skrevet i samme omgang, og
testene for admin-stamdata, gæstetype og takeaway-admin blev skrevet efter koden. Det er en afvigelse
fra princippet om TDD og står her, så det kan nævnes i rapporten.

## Afvigelser fra plan og tasks

| Emne | Plan/tasks | Implementeret | Hvorfor |
|---|---|---|---|
| Reference hos Nets | Købets id | Betalingens id (`payments.id`) | Samme reference for frokost og takeaway; verify tjekker, at reference og beløb passer |
| `payments` | Kolonner fra data-model | Ekstra `checkout_url`, `charge_id`; fejlårsager `rejected` og `gateway_error` | Genoptag betaling fra "Mine køb"; refusion ved afvist bestilling |
| Udløbsjob | Annullér afventende efter 15 min | Spørger Nets først (verify), annullerer derefter | En betaling, der faktisk er gennemført, må ikke annulleres |
| Testgateway | – | `PAYMENT_GATEWAY=fake` med testside i API'et | Offline demo, tests og belastningstest uden at ramme Nets |
| Takeaway-kontrakt | Heltals-id'er | UUID | Samme id-type som resten af databasen |
| Ekstra endpoints | – | `GET /admin/hubs`, `GET /staff/takeaway/outlets`, `GET /admin/takeaway-settings` | Frontendens valglister |
| Ordre-DTO | – | `theme` (dagens visuelle udtryk) på betalte bestillinger | T040 kræver dagens udtryk på ordrebekræftelsen |
| Frontend-mapper | `(staff)/`, `(admin)/` | `app/staff/`, `app/admin/` | Route-grupper giver ikke URL-præfiks, så `(staff)/takeaway` og `(guest)/takeaway` ville kollidere |
| Animation | `react-native-reanimated` | React Natives `Animated` | Virker på web uden ekstra opsætning; nok til mønster og ringeffekt |
| Komponenttest af polling (T048) | Komponenttest med falske timere | Test af `startPolling` med falske timere | Logikken er trukket ud i `src/lib/poller.ts`; ingen React-testopsætning i Expo-projektet |
| Import | – | Dagsrækker uden for filens måned springes over | HUB2's septemberfil har 1.–2. oktober; ellers dobbelttælling |
| T051 (fase 2) | `takeaway-expiry.test.js` | Ligger i `takeaway-status.test.js` | Samme opsætning som status-testene |

## Ikke gjort (kræver gruppen)

- Nets-adapteren er ikke afprøvet mod en rigtig testkonto (fase 1 T017, T064; fase 2 T067):
  kræver testnøgler, iPhone og HTTPS-tunnel.
- Tableau-dashboardet (fase 1 T060) skal bygges i Tableau Desktop; vejledning i `docs/tableau/README.md`.

## Constitution-tjek

| Princip | Status |
|---|---|
| 2 Nets bekræfter betalingen | Opfyldt: kun `verify()` hos gatewayen sætter en betaling til bekræftet; webhooks kalder samme verify |
| 3 Digital betalingsbekræftelse | Opfyldt: betalingsskærmen vises kun ved bekræftet betaling samme dag, med "Testbetaling", ur og dagens udtryk |
| 4 Få trin og svartid | Opfyldt i webappen (3 trin frokost, 4 trin takeaway); k6 viser p95 langt under 2 s. Mobil/tablet skal afprøves på de rigtige enheder |
| 5–6 Data, priser og Tableau | Opfyldt: serveren beregner prisen; reporting-skema og `tableau_reader` med kun SELECT. Dashboardet mangler |
| 7 Sikkerhed og roller | Opfyldt: 401/403-tests, intern pris kun efter bekræftelse, `.env` i `.gitignore`, ingen secrets i historikken, logs uden adgangskoder og tokens (gennemgået 8/12) |
| 8 Lagdelt arkitektur | Opfyldt: frontend → REST/OpenAPI → database; betalings- og kasseadapter bag interfaces |
| 9 Dataintegritet | Opfyldt: øre som heltal, foreign keys, transaktioner, test af tilbagerulning |
| 10 Én kommando | Opfyldt: `docker compose up --build` med healthchecks; afprøvet fra frisk klon |
| 11 Tests | Opfyldt for de automatiske punkter; demoforløbet mod Nets mangler |
| 12 AI og ejerskab | Denne log; gruppen udfylder "Egne ændringer" nedenfor |

## Egne ændringer

_Udfyldes af gruppen: hvad har I selv rettet, valgt fra eller tilføjet efter AI'ens forslag?_
