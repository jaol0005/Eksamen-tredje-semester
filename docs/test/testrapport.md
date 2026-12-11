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

### Takeaway POC, 11. december 2026

Isoleret Fake-test: HUB-retter, tider, antal- og prisvalidering, idempotent oprettelse, adgang, betaling, historik, køkkenets betalte ordrer og gyldige statusovergange. Separat statuskontrol: afventende, afvist, godkendt og gentagen verificering. Mobilbrowser 390×844: fiktiv registrering, HUB2, to portioner, tid, Fake-betaling og ordrebekræftelse. Nets takeaway, iOS/Android-enheder og personlig virksomhedsaccept kræver manuel test.

Afsluttende regression mod fase 2-API: 40 backend-enhedstests, frontend-typecheck, OpenAPI-YAML, isoleret morgenkøb og billetgrænser samt isoleret takeaway-test med ejerskabs- og køkkenkontrol bestået. Alle fire hovedservices meldte healthy efter genstart. Browserens Fake-test dækker en mobil viewport; Native iOS/Android og takeaway via Nets kræver fortsat manuel kontrol.

### Kombineret frokost og takeaway

Isoleret Fake-backendtest kontrollerer serverberegnet total, to frokostdage og én selvstændig afhentning, pris-/antals-/tidsvalidering, idempotens og separate bekræftelser. Mobilbrowser 390×844: Takeaway fra navigation og forside, Kayīs, kombineret køb og særskilt takeaway-bekræftelse. Nets Sandbox for den samlede bestilling kræver manuel test.

Supplerende regression: alle tre købsformer blev gennemført i mobilbrowser med Fake. Det kombinerede køb blev kontrolleret i købshistorik og køkkenoversigt; afventende og afvist kombineret betaling blev kontrolleret i betalingstests. 43 backendtests og frontend-typecheck bestod. Fysisk mobil, PWA-opdatering af en allerede installeret app og kombineret Nets Sandbox-betaling mangler manuel kontrol.

### Levende betalingsbaggrund

Isoleret mobilbrowser 390×844: aktiv frokost og takeaway viste skærmdækkende former; CSS-transform ændrede sig automatisk. Klik på frokostens kort blev afprøvet. Backendtest kontrollerede, at afhentet takeaway mister aktivt tema. Visuelle screenshots blev gennemgået. Animation og farveskift gør statiske screenshots lettere at opdage, men forhindrer ikke skærmoptagelser eller anden kopiering. Fysisk iOS/Android og manuel Nets-test er åbne.

### Manuel Nets-test og afvist betaling

Brugeren har manuelt gennemført takeaway og en samlet Nets Sandbox-betaling på 160,95 kr.; betaling og takeaway-bekræftelse fungerede. En afvist Nets-betaling er endnu ikke dokumenteret som manuelt gennemført.

Nexis officielle [testkort](https://developer.nexigroup.com/nexi-checkout/en-EU/docs/test-card-processing/) angiver Visa 4925 0000 0000 0087 til en fejlet reservation; brug fremtidig udløbsdato og tre valgfrie CVC-cifre i testmiljøet. Nexis [Embedded Checkout-guide](https://developer.nexigroup.com/nexi-checkout/en-EU/docs/web-integration/integrate-checkout-on-your-website-embedded/) beskriver `payment-completed` ved gennemført betaling. Vores app går videre på dette event og spørger altid backend. Guiden fastslår ikke, at en afvisning udsender dette event; afvisningen kan derfor blive vist i Nets-formularen og kræver en separat manuel Sandbox-kontrol. Appens egen røde fejlside skal testes med FakePaymentGateway, når backend rapporterer `failed`; en afventende status giver ingen gyldig billet.

Isoleret mobilbrowsertest med Fake: kombineret køb med to frokostdatoer viste samlet beløb og separate kort; direkte links åbnede en frokostbillet og takeaway-bestillingen. Afvist Fake-betaling gav rød fejlskærm, sur smiley og mulighed for nyt forsøg uden aktiv billet. Manuel Nets-test med afvisningskortet er fortsat åben.

### Manuel tilbagemelding 11. december 2026
Ejeren har manuelt gennemført kombineret Nets Sandbox-betaling på 160,95 kr., kontrolleret takeawaybekræftelsen og testet et afvist Nets-testkort. Nets viste afvisningen i betalingsformularen; betalingsforsøget forblev derefter åbent. Sikker afslutning, genoptagelse og fornyet forsøg med faktisk Nets Sandbox kræver en separat manuel regressionstest. Ingen rigtige betalinger er anvendt.

Automatisk POC-kontrol: 50 backend-enhedstests bestået, herunder syv tests af sikker afslutning af afventende betaling. Isolerede Fake-tests bestod for genoptagelsesoplysninger, annullering, nyt forsøg, verificering, idempotens, kombineret køb, køkkenstatus og adgangskontrol. Profilfaner, indstillinger og køkkenoversigt blev åbnet i browser ved 390 px. Testprofilen havde ingen aktive eller kommende billetter; direkte åbning af disse kort skal derfor stadig afprøves manuelt. Faktisk genoptagelse og annullering hos Nets skal verificeres manuelt. Tidligere manuelle Nets-resultater ændres ikke af Fake-testene.
