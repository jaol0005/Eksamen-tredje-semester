# Research: Fase 1 – Frokostbetaling

**Date**: 2026-12-07 | **Plan**: [plan.md](./memory/plan.md)

Hver beslutning har formen Decision / Rationale / Alternatives considered. Fase 2's
[research.md](./research.md) bygger på de samme beslutninger om Nets (R1, R2), som ejes her.

## R1. Betalingsintegration: Nets Easy (Nexi Checkout) testmiljø

- **Decision**: Nexi Checkout (tidl. Nets Easy) Payment API v1 i testmiljøet
  (`https://test.api.dibspayment.eu`) med hostet betalingsside. Endpoints: `POST /v1/payments`
  (opret, med `order.reference`, beløb i øre, `checkout.integrationType = HostedPaymentPage`,
  `returnUrl` og `notifications.webHooks`), `GET /v1/payments/{paymentId}` (status via
  `summary.reservedAmount`/`chargedAmount`/`cancelledAmount`), `POST /v1/payments/{id}/charges`
  (med `Idempotency-Key`) og `POST /v1/payments/{id}/cancels`. Webhooket bruges kun som signal;
  status hentes altid med `GET` (C2).
- **Rationale**: Constitution kræver Nets testmiljø bag et adapter-interface. Den hostede side
  betyder, at vores server aldrig ser kortdata (C7, FR-010).
- **Alternatives considered**: Indlejret checkout (Checkout.js) – mere frontend-arbejde og sværere
  i en PWA på iPhone. Stole på webhook-indholdet eller på klientens "betaling gennemført" –
  opfylder ikke C2 og FR-007.
- **Skal tjekkes**: Endpoints og felter tjekkes mod testkontoen ved første integration (T017).
  Webhooks kræver en offentlig HTTPS-adresse; uden den er tilbagevenden + `verify` nok til C2.
  Kilde: developer.nexigroup.com/nexi-checkout, læst 2026-12-07.

## R2. Kort, Apple Pay og MobilePay (C7, FR-012)

| Metode | Testes i Nets testmiljø | Simuleres | Udskudt |
|---|---|---|---|
| Kort | Ja, med Nets' testkort, inkl. et afvist kort | `FakePaymentGateway` i automatiske tests | – |
| MobilePay | Kun hvis gruppens testkonto har MobilePay aktiveret; tjekkes i første uge | Ellers vælges metoden i appen, og betalingen gennemføres med testkort; gemmes med `method_simulated = true` og vises som "MobilePay (simuleret)" | Rigtigt MobilePay-app-flow |
| Apple Pay | Nej: kræver domæneverifikation og HTTPS på et rigtigt domæne | Som MobilePay, vist som "Apple Pay (simuleret)" | Apple Pay på et verificeret domæne |

- **Decision**: Kort demonstreres ægte mod Nets. Wallets testes ægte, hvis testkontoen tillader
  det, ellers simuleres de som beskrevet. Projektmemory (2/12): Apple Pay simuleres, kort testes
  i Nets testmiljø.
- **Rationale**: Den hostede side gør, at appen ikke skal ændres, hvis wallets aktiveres senere.
- **Alternatives considered**: Egen mock-side for alle metoder – demonstrerer ikke Nets.

## R3. Pris og gæstetype

- **Decision**: `catalog.priceFor(productId, guestType, at)` finder prisen i `prices` for den
  bekræftede gæstetype, gyldig på købstidspunktet. Beløb og gæstetype kopieres til `payments`.
  Request-skemaer er zod `strict()`, så `price`, `amount` og `guestType` giver 400 med en dansk
  besked. Seed: Frokost intern 3.095 øre, ekstern 6.190 øre (Prisoversigt.xlsx).
- **Rationale**: C5, C7, FR-004, FR-021. En 400 er lettere at teste end at ignorere felterne
  stiltiende; spec US3 scenarie 4 ("ignoreres") er opfyldt, fordi prisen aldrig beregnes ud fra dem.
- **Alternatives considered**: Pris i frontenden – strider mod C5.

## R4. Dagens visuelle udtryk (FR-013–FR-015, C3)

- **Decision**: `lib/daily-theme.js` beregner `HMAC-SHA256(DAILY_THEME_SECRET, 'YYYY-MM-DD')` for
  den danske dato og bruger bytes til at vælge (a) én af 12 farvepaletter med 3 farver og god
  kontrast, (b) ét af 24 symboler (fx stjerne, blad, bølge), (c) et mønster-seed. To på hinanden
  følgende dage får aldrig samme palet (hvis HMAC giver samme, tages den næste). Skærmen
  animerer mønsteret langsomt, viser et ur med sekunder og en ringeffekt ved berøring.
- **Rationale**: Et udtryk, der kræver en hemmelig nøgle, kan ikke forberedes på forhånd, og et
  stillestående skærmbillede har hverken bevægelse, ur eller berøringseffekt. Skærmbilleder fra
  samme dag kan stadig kopieres; det er en kendt begrænsning (spec, Edge Cases).
- **Alternatives considered**: Farve efter ugedag – kan forudsiges og gentages hver uge.
  QR-kode – ude af scope i 2.0.0. Signeret token på skærmen – kræver en scanner for at give værdi.

## R5. Fra Nets tilbage til betalingsskærmen (FR-006, FR-007)

- **Decision**: `returnUrl = {PUBLIC_WEB_URL}/lunch/return?purchaseId=…`. Siden kalder
  `POST /verify` én gang og poller derefter `GET /api/lunch/purchases/{id}` hvert 2. sekund i op
  til 30 sekunder. Ved `confirmed` åbnes betalingsskærmen automatisk; ellers vises "Betalingen
  afventer bekræftelse" med knappen "Tjek igen".
- **Rationale**: Holder flowet på 3 trin (FR-006) og bekræfter først efter backendens
  verificering (FR-007). Statusopslaget er det kald, k6 måler (FR-020).
- **Alternatives considered**: WebSocket/SSE – ekstra infrastruktur til et kort vindue.

## R6. Afventende betalinger og nye forsøg (FR-008, FR-011, US1 scenarie 5)

- **Decision**: Har gæsten en `pending` frokostbetaling fra de sidste 15 minutter til samme
  salgssted, returnerer `POST /api/lunch/purchases` den eksisterende betaling og `checkoutUrl`
  (200) i stedet for at oprette en ny. Et job hvert 5. minut annullerer `pending` betalinger ældre
  end 15 minutter hos Nets og sætter `failed`/`expired`. En sen bekræftelse af en udløbet
  betaling annulleres eller refunderes hos Nets og logges. Jobbet er idempotent og deles med fase 2.
- **Rationale**: Gæsten trækkes ikke to gange ved et nyt forsøg, og der opstår ingen ugyldig
  betaling (C2, C10).
- **Alternatives considered**: Altid ny betaling – risiko for to reservationer.

## R7. Belastningstest (FR-020, C4)

- **Decision**: `load/k6/lunch.js` kører 5 minutter med konstant ankomstrate på 30 køb/min
  (over 2 × 11 tx/min fra kassedata kl. 11.30–11.44), hver iteration: login (genbrugt token) →
  menu → opret køb → verify (mod `FakePaymentGateway`) → 3 statusopslag → kvittering. Tærskel:
  `http_req_duration{name:status}` p95 < 2000 ms. Kører som `docker compose --profile load run k6`.
- **Rationale**: Måler vores egne API-kald; Nets' svartid måles separat i demoforløbet.
- **Alternatives considered**: Belastning mod Nets testmiljø – ikke meningsfuldt.

## R8. Import af kassedata (FR-026, FR-027, KD)

- **Decision**: `ExcelExportImportAdapter` (exceljs) læser tre ark pr. fil: *PLU rapport Total*
  (antal og beløb inkl. moms pr. vare for måneden), *PLU rapport Total (2)* (antal pr. vare pr.
  dag) og *Time rapport* (transaktioner pr. kvarter for måneden). HUB, salgssted og måned udledes
  af filnavnet. PLU 378 = frokost intern, PLU 381 = frokost ekstern; øvrige varer `other`.
  Data gemmes i aggregeret form (måned, dag, kvarter), fordi filerne ikke har enkelttransaktioner.
  Kvarterer gemmes som dansk klokkeslæt pr. måned.
- **Afstemning**: September 2026: 25.458 frokoster og 81.367.550 øre (813.675,50 kr.) på tværs af
  de fem salgssteder; oktober 23.558 frokoster (gruppens analyse i `analyse/salg.csv`).
- **Rationale**: Matcher filernes struktur og gruppens tidligere analyse (`analyse/parse.py`).
  Idempotens via filens SHA-256 og UNIQUE-nøgler.
- **Alternatives considered**: Konvertering til CSV i hånden – et manuelt trin (C5).

## R9. Tableau (FR-027, FR-028)

- **Decision**: Tableau Desktop forbinder direkte til PostgreSQL som `tableau_reader` (kun
  `SELECT` på `reporting`). Dashboardet gemmes som `tableau/madkastellet.twb` med visning a–d.
  Som reserve kan `reporting.v_sales` eksporteres til CSV med `\copy`.
- **Rationale**: Ingen manuel bearbejdning, og Tableau kan ikke skrive (C5, C6).
- **Alternatives considered**: Rapporter i appen – ude af scope (FR-023).

## R10. Verificering af lejermail (FR-003)

- **Decision**: Engangslink med 32 tilfældige bytes, gemt som SHA-256-hash med udløb efter 24 timer
  og kun brugbart én gang. `MailSender`-adapter med SMTP; i udvikling og demo sendes til Mailpit
  (`mail`-service i Compose, web-UI på port 8025). Kun domæner i `lessee_domains` accepteres.
- **Rationale**: Gæsten kan ikke selv gøre sig intern (C7), og der logges ingen tokens.
- **Alternatives considered**: Kun admin-bekræftelse – spec kræver begge veje. Kode i loggen –
  strider mod C7.

## R11. Demo på iPhone (FR-018, C10)

- **Decision**: PWA'en serveres af `web` og kalder API'et via samme origin (`/api` proxies til
  `api`). Til demoen bruges en HTTPS-tunnel (fx Cloudflare Tunnel) eller en maskine på samme
  netværk, så iPhone kan nå appen, og Nets kan sende gæsten tilbage. `PUBLIC_WEB_URL` sættes i
  `.env`. Opsætningen afprøves på fremvisningsnetværket senest 14/12.
- **Rationale**: C10 kræver demoen afprøvet på de rigtige enheder og netværk; HTTPS kræves for
  service worker og for webhooks.
- **Alternatives considered**: Expo Go-app – constitution kræver browser-PWA.
