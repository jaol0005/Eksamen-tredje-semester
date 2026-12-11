# Testrapport

> **Historisk reference – gruppens tidligere implementering.** Alle resultater nedenfor blev
> registreret mod den tidligere gruppeløsning og dens testdata. Applikationskoden er siden fjernet
> fra denne branch. Rapporten dokumenterer ikke tests for den selvstændige implementering og skal
> erstattes af nye resultater, når de relevante Tasks er udført.

Rapporten viser, hvilke automatiske tests der dækker hvert testpunkt i constitution princip 11,
og resultatet af den seneste kørsel. Testene køres mod testgatewayen (`PAYMENT_GATEWAY=fake`) og
en separat testdatabase (`madkastellet_test`). Se README, afsnittet "Tests", for kommandoerne.

## Seneste kørsel

| Dato | Del | Testfiler | Tests | Resultat |
|---|---|---|---|---|
| 2026-12-08 | Backend (unit, integration, kontrakt) | 24 | 225 | Alle bestået |
| 2026-12-08 | Frontend (beløb, tider, kurv, polling) | 3 | 15 | Alle bestået |
| 2026-12-08 | Lint og typetjek (backend og frontend) | – | – | Ingen fejl |

## Testpunkter i princip 11

Filerne ligger i `backend/tests/`. "F1" er fase 1 (frokost), "F2" er fase 2 (takeaway).

| # | Testpunkt | Dækket af | Resultat |
|---|---|---|---|
| 1 | En testbetaling vises først som betalt efter verificering hos Nets via betalingsadapteren | `integration/payments-verify.test.js` (bekræfter kun efter verificering, forkert beløb eller reference afvises); F1 `integration/lunch-payment.test.js`; F2 `integration/takeaway-payment.test.js` | Bestået |
| 2 | Afventende, afviste og annullerede betalinger | `integration/payments-verify.test.js` (declined, cancelled, pending, udløb og sen bekræftelse, der annulleres hos Nets); F1 `integration/lunch-payment.test.js` og `integration/lunch-receipt.test.js` (betalingsskærmen kan ikke åbnes); F2 `integration/takeaway-payment.test.js` og `integration/takeaway-staff-list.test.js` (vises ikke for køkkenet) | Bestået |
| 3 | Manglende svar fra betalingsgatewayen | `integration/payments-verify.test.js` (timeout ved oprettelse og verify, database der ikke svarer midt i bekræftelsen); F1 `integration/lunch-payment.test.js` (502/504); F2 `integration/takeaway-payment.test.js` (504, bestillingen afventer stadig) | Bestået |
| 4 | Gentagne og samtidige bekræftelser giver én betalingsbekræftelse og højst én betalt takeaway-bestilling | `integration/payments-verify.test.js` (10 samtidige verify, gentaget webhook); F1 `integration/lunch-payment.test.js`; F2 `integration/takeaway-payment.test.js`; samtidige udleveringer i `integration/takeaway-status.test.js` | Bestået |
| 5 | Intern og ekstern pris og forsøg på at sende en anden pris eller gæstetype fra klienten | F1 `integration/lunch-price.test.js` (pris, beløb og gæstetype i body → 400); F2 `integration/takeaway-price.test.js` (unitPrice → 400, intern pris kun for bekræftede); `integration/users-guest-type.test.js` (mailbekræftelse og admin) | Bestået |
| 6 | 401, 403 og de øvrige fejlkoder | `integration/health-auth.test.js`, `integration/lunch-auth.test.js`, `integration/takeaway-auth.test.js`, `integration/admin-masterdata.test.js`, `integration/takeaway-admin.test.js`, `integration/takeaway-slots.test.js` (400/409 for passerede tider og frist); kontrakttests i `contract/` tjekker svar mod OpenAPI, og at alle routes er dokumenteret | Bestået |
| 7 | Import og tydelig adskillelse mellem historiske data og appens testdata | `integration/import.test.js` (ingen dubletter, appdata uændret, "Ukendt"); `integration/import-takeaway.test.js` (takeaway og afhentnings-HUB); `integration/reporting-view.test.js` (Kilde og Testbetaling, status for takeaway, `tableau_reader` kan kun læse) | Bestået |

Afstemningen mod de rigtige kassedata (september: 25.458 frokoster og 81.367.550 øre; 1.128
takeaway-retter og 4.510.000 øre) kører kun, når filerne ligger i `data/kassedata/`. Den bestod
2026-12-08.

## Belastningstest (princip 4)

| Test | Belastning | p95 | Fejl | Rapport |
|---|---|---|---|---|
| Frokost | 30 køb i minuttet i 5 minutter | 8 ms | 0 % | `docs/test/k6-lunch.md` |
| Takeaway | 30 bestillinger i minuttet i 5 minutter | 23 ms | 0 % | `docs/test/k6-takeaway.md` |

Kravet er under 2 sekunder (p95) ved mindst 22 transaktioner i minuttet.

## Ikke dækket af automatiske tests

- Demo-flowet mod Nets' rigtige testmiljø og på iPhone (fase 1 T064, fase 2 T067). Resultatet
  skal stå i `docs/test/nets-demo.md`.
- Betalingsskærmens udseende og berøring på en fysisk telefon. Det er afprøvet manuelt i
  browserens mobilvisning.

### Virksomhedsfeedback – lokal udvikling 10. december 2026

- Isoleret PostgreSQL-database og FakePaymentGateway: migration, registrering og Mailpit-verificering, backendbestemt gæstetype og pris, én intern, én ekstern, én intern + to eksterne samt kun eksterne bestod. Parallelle ens betalingsforsøg genbrugte købet. Lukket salgssted blev afvist; betaling og portionsantal kunne læses i rapporteringsvisningen.
- Browser, 390 px: registrering, Mailpit-link, intern status, 154,75 kr. for tre personer, fake-checkout og billet gennemført. En særskilt simuleret billet blev visuelt kontrolleret: baggrundsformer bevægede sig og reagerede ved tryk. Dette er ikke en fysisk iOS- eller Android-test.
- 40 unit-tests bestod i en særskilt testinstallation. Frontend typecheck og OpenAPI YAML-parse bestod.
- Den tidligere oplyste vellykkede Nets Sandbox-betaling var før disse ændringer. Godkendt og afvist Nets-gruppebetaling samt afventende status skal afprøves igen i Nets Sandbox; de er ikke verificeret af ovenstående fake-test. Kayīs/Madboderne kræver bekræftede frokostlukketider.

### Forudbestilling – isoleret test

En isoleret PostgreSQL-database og FakePaymentGateway blev brugt til at kontrollere migration, registrering og Mailpit, tidligere og ikke-tilgængelige datoer, prismanipulation, én/flere/alle tilgængelige datoer, samlet pris, parallelle og gentagne betalingsforsøg, separat kommende billet pr. dato, aktivt tema kun inden for billettens tidsrum, udløb, lukkedage og rapportering. Et fuldt forløb i Chrome ved 390 px omfattede registrering, Mailpit, tre datoer for én intern og to eksterne (464,25 kr.), én fake-betaling, tre kommende billetter og samlet købshistorik. Fysiske native enheder og en faktisk Nets Sandbox-betaling for flere datoer er ikke testet; disse kræver manuel verifikation. Tests af aktive og udløbne billetter benyttede ændrede tidspunkter alene i den isolerede testdatabase.

### Morgenkøb – 11. december 2026

I en isoleret FakePaymentGateway-database bestod test af lokal midnat, kl. 08.18, åbningstid, tidspunktet før lukning og lukketid i Europe/Copenhagen samt sommertid, weekend, konfigureret lukkedag og syvdagesperioden. Et simuleret køb før åbning gav en betalt billet uden aktivt tema; isolerede testtidspunkter kontrollerede efterfølgende aktiv og udløbet billet. Samme morgenkøb og neutral billet blev gennemført i Chrome ved 390 px. Den opdaterede API viste dagens dato som tilgængelig før åbning. Nets blev ikke genafprøvet i denne fejlrettelse.

### Fase 1 – afsluttende billetgyldighed

Brugeren har manuelt verificeret registrering, e-mailverificering, intern pris, Nets Sandbox-betaling, forudbestilling og morgenkøb. I isoleret Fake-miljø er morgenkøb efterfulgt af aktiv billet med dagens tema, fremtidig neutral billet, udløb, lukkedage samt lokal midnat og sommertid testet. Aktivering fra midnat er vores fortolkning af ønsket om heldagsgyldighed. Fuld Nets-regression for alle fejlsituationer kræver fortsat manuel test.
