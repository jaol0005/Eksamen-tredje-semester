# Testresultater – selvstændig Fase 1

Dato: 2026-12-09
Branch: `jazmin-implementation`
Omfang: denne selvstændige implementering. Historiske rapporter fra gruppens løsning er ikke anvendt som evidens.

## Automatiske og lokale kontroller

| Kontrol | Resultat | Evidens og begrænsning |
|---|---|---|
| Backend unit tests | Bestået tidligere i dette implementeringsforløb: 21 tests i 5 filer | En afsluttende genkørsel 2026-12-09 kunne ikke starte, fordi disken var fuld (`ENOSPC`). |
| Backend ESLint | Bestået 2026-12-09 | `cd backend && npm run lint` afsluttede med kode 0. |
| Frontend TypeScript | Bestået 2026-12-09 | `cd frontend && npm run typecheck` afsluttede med kode 0. |
| Expo web-export | Bestået tidligere i dette implementeringsforløb | Afsluttende genkørsel kunne ikke oprette `frontend/dist` på grund af `ENOSPC`; PWA-export er derfor ikke genverificeret efter de seneste ændringer. |
| Docker Compose og migrations | Bestået tidligere i dette implementeringsforløb | API, database, web og Mailpit blev startet; migrations 001–003 blev anvendt. Eksisterende navngivet PostgreSQL-volume blev bevaret. |
| Fake-betalingsflow og API-smoke | Bestået tidligere i dette implementeringsforløb | Websession/CSRF, HUB/salgssted, idempotent dubletkøb, Fake-verificering, kvittering/tema, Tableau-læseadgang, rollecheck, mailbekræftelse og admin-API blev afprøvet. Smoke-scriptet fjerner sin tilfældige testbruger. |
| OpenAPI | Bestået tidligere i dette implementeringsforløb | YAML kunne parses; kontrakten var synkroniseret med `backend/openapi.yaml`. |

## Belastningstest

Kørt med Docker Compose-profilen `load` og `FakePaymentGateway`, 5 VUs og 0,5 iterationer/sekund i 5 minutter:

- 150 komplette frokostbetalingsiterationer; 0 afbrudte.
- 454/454 checks bestået; 0 mislykkede checks.
- 456 HTTP-forespørgsler; 0 fejlede forespørgsler.
- `lunch_flow_failures`: 0 %.
- Statusopslag: gennemsnit 3,46 ms, p95 5 ms (krav < 2.000 ms).
- HTTP samlet p95: 16,9 ms.
- Kun Fake-betaling blev anvendt; testen verificerer ikke Nets.

k6 oprettede én isoleret, tilfældig testbruger. Oprydningskommandoen blev forsøgt via Docker, men Docker-socketen var ikke tilgængelig i sandboxen, og det udvidede kald gav ikke et bekræfteligt resultat. Kontrollér og fjern kun den tilfældige bruger, som blev oprettet af denne k6-kørsel, og dens betalings-/sessionsrækker, hvis den fortsat findes. Ingen andre brugerdata må ændres.

## Ikke verificeret eller eksternt blokeret

- Nets/Nexi testkonto, API-secret, Hosted Payment Page, webhooks, HTTPS-retur og testkortscenarier er ikke gennemført. Der er ikke anvendt rigtige penge eller produktionsnøgler.
- iOS- og Android-native builds, SecureStore på enheder, deep links/app links og EAS-signering er ikke afprøvet.
- Manuel visuel og tilgængelighedsgennemgang på mobil, tablet og computer er ikke udført.
- Historiske kassedata er ikke importeret; der var ingen kildefiler til rådighed i `data/kassedata/`.
- Tableau Desktop-workbook og visuel rapport er ikke bygget eller afprøvet. Databaseviews og read-only-rollen blev kontrolleret i API-smoke.
- Frisk kloning og genstart uden eksisterende Docker-volume er ikke afprøvet.

## Afsluttende miljøforhold

Ved afsluttende lokale genkørsler var filsystemet på 100 % med ca. 109 MiB ledigt. Backendtests og Expo-export fejlede derfor før testkoden/export kunne køre (`ENOSPC`). Backend-lint og frontend-typecheck gennemførte. Frigør diskplads uden at slette Docker-volumes eller brugerdata, og gentag unit tests samt Expo-export.
