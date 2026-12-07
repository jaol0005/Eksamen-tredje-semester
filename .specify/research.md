# Research: Fase 2 – Takeaway

**Date**: 2026-12-07 | **Plan**: [plan2.md](./memory/plan2.md)

Hver beslutning har formen Decision / Rationale / Alternatives considered.

## R1. Betalingsintegration: Nets Easy (Nexi Checkout) testmiljø

- **Decision**: Brug Nexi Checkout (tidl. Nets Easy) Payment API v1 i testmiljøet
  (`https://test.api.dibspayment.eu`) med hostet betalingsside. Endpoints: `POST /v1/payments`
  (opret), `GET /v1/payments/{paymentId}` (hent status; `summary.reservedAmount`,
  `chargedAmount`, `cancelledAmount`), `POST /v1/payments/{paymentId}/charges` (træk, med
  `Idempotency-Key`) og `POST /v1/payments/{paymentId}/cancels`. Webhooks registreres pr.
  betaling i `notifications.webHooks` med en `authorization`-værdi, som backenden tjekker.
  Webhooket bruges kun som signal; status hentes altid med `GET` (C2).
- **Rationale**: Constitution kræver Nets testmiljø bag et adapter-interface. Den hostede side
  betyder, at vores server aldrig ser kortdata (C7). `Idempotency-Key` og vores egen unikke
  `gateway_payment_id` dækker gentagne bekræftelser.
- **Alternatives considered**: Indlejret checkout (Checkout.js) – mere frontend-arbejde og
  sværere i en PWA på iPhone. Stole på webhook-indholdet – opfylder ikke C2's krav om
  verificering hos Nets.
- **Kilde**: developer.nexigroup.com/nexi-checkout (Payment API v1 og "Test environment"),
  læst 2026-12-07. Endpoints og felter SKAL tjekkes igen mod testkontoen ved første integration.

## R2. Kort, Apple Pay og MobilePay i testmiljøet (C7)

| Metode | Testes i Nets testmiljø | Simuleres | Udskudt |
|---|---|---|---|
| Kort | Ja, med Nets' testkort, inkl. afvist kort | `FakePaymentGateway` i automatiske tests | – |
| MobilePay | Kun hvis gruppens testkonto har MobilePay aktiveret; tjekkes i første uge | Ellers vælges metoden i appen, og betalingen gennemføres med testkort; markeres "MobilePay (simuleret)" | Rigtig MobilePay-app-flow |
| Apple Pay | Nej: kræver domæneverifikation og HTTPS på et rigtigt domæne | Som MobilePay: valg i appen, gennemført med testkort, markeret "(simuleret)" | Apple Pay på et verificeret domæne |

- **Decision**: Kort er den betalingsmetode, der demonstreres ægte mod Nets. De to wallets
  testes ægte, hvis testkontoen tillader det, ellers simuleres de som beskrevet.
- **Rationale**: Testmiljøets dokumentation nævner kort og faktura, ikke wallets. Den hostede side
  gør, at appen ikke skal ændres, hvis wallets bliver aktiveret senere.
- **Alternatives considered**: Egen mock-betalingsside til alle metoder – demonstrerer ikke Nets.

## R3. Pris og gæstetype

- **Decision**: Prisen slås op i `prices` for (`product_id`, bekræftet `guest_type`, gyldig på
  bestillingstidspunktet) og kopieres til `takeaway_order_lines.unit_price_ore`. Request-skemaet
  er `strict()`, så felterne `price`, `amount` og `guestType` giver 400.
- **Rationale**: C5 og C7. Kopien låser beløbet på betalte bestillinger (FR-023).
- **Alternatives considered**: Ignorere ukendte felter stiltiende – sværere at teste og at
  opdage misbrug.

## R4. Afhentningstider

- **Decision**: `takeaway_settings` pr. salgssted: ugedage, start, slut, intervallængde (15 min),
  bestillingsfrist (kl. 14.00 samme dag) og horisont (5 åbningsdage). Ledige tidspunkter beregnes
  af serveren i dansk tid (`Europe/Copenhagen`) og gemmes som `timestamptz`. Serveren afviser et
  tidspunkt, der ikke er et gyldigt interval, er passeret eller efter fristen (FR-006).
- **Rationale**: Spec'ens antagelser; admin kan ændre dem (FR-024). Beregning på serveren gør
  sommer/vintertid ens for alle klienter.
- **Alternatives considered**: Faste tidspunkter i koden – kan ikke ændres af admin.

## R5. Køkkenets opdatering

- **Decision**: Oversigten henter `GET /api/staff/takeaway/orders` hvert 10. sekund, mens siden
  er åben, med `If-None-Match`/ETag, så uændrede svar er små.
- **Rationale**: Opfylder < 30 s (FR-019) med ca. 23 bestillinger pr. dag uden ekstra
  infrastruktur. Virker ens i PWA på tablet.
- **Alternatives considered**: WebSocket eller Server-Sent Events – hurtigere, men mere at
  bygge, teste og forklare; ikke nødvendigt ved den volumen.

## R6. Ordrenummer, "Ikke afhentet" og afventende betalinger

- **Decision**: Ordrenummer `T-` + 3 cifre, fortløbende pr. salgssted og afhentningsdag
  (`UNIQUE(outlet_id, pickup_date, daily_number)`), tildelt i transaktionen ved oprettelse.
  Et job i API-processen kører hvert 5. minut og (a) sætter `paid`/`ready`-bestillinger, hvis
  afhentningstid for dagen er slut, til `not_collected`, (b) annullerer `pending` betalinger
  ældre end 15 minutter hos Nets og sætter bestillingen til `failed`. Jobbet er idempotent.
- **Rationale**: Kort nummer, der kan siges højt (FR-014). Bortfald svarer til fase 1 (FR-021).
- **Alternatives considered**: UUID som ordrenummer – kan ikke læses højt. Separat
  cron-container – en ekstra service uden behov.

## R7. Belastningstest (C4)

- **Decision**: k6-scenariet `load/k6/takeaway.js` kører 5 minutter med konstant ankomstrate
  på 30 iterationer/min (over 2 × 11 tx/min), hvor hver iteration er menu → ledige tider →
  opret bestilling → verificér (mod `FakePaymentGateway`) → hent status, samt staff-oversigten
  hvert 10. sekund. Tærskel: `http_req_duration{group:status}` p95 < 2000 ms. Kører som
  container med `docker compose --profile load run k6`.
- **Rationale**: Måler vores egne API-kald, som C4 kræver; Nets' svartid er uden for vores
  kontrol og måles separat i demoforløbet.
- **Alternatives considered**: Belastning mod Nets testmiljø – ikke tilladt/meningsfuldt.

## R8. Tableau og import

- **Decision**: Udvid `reporting.v_sales` med takeaway (`sales_type`, `pickup_at`, `status`).
  Importen markerer linjer fra arkene *PLU rapport Take Away Specialities* som `takeaway` og
  udleder HUB af varetitlen med mønsteret `HUB ?([123])`; ellers `NULL` (vist som "Ukendt").
  Databaserollen `tableau_reader` har kun `SELECT` på `reporting`-skemaet.
- **Rationale**: C5, C6, FR-028, FR-029. Afstemning: september 1.128 stk. / 4.510.000 øre.
- **Alternatives considered**: CSV-eksport – kræver et manuelt trin pr. opdatering.
