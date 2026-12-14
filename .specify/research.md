# Research: Fase 2 – Takeaway

**Date**: 2026-12-08 | **Plan**: [plan2.md](./memory/plan2.md)

Hver beslutning har formen Decision / Rationale / Alternatives considered.

## R1. Betalingsintegration: Nets Easy (Nexi Checkout) testmiljø

- **Decision**: Fase 2 genbruger fuldt ud [fase 1's Nets-beslutning](./research-fase1.md#r1):
  `nets_test` med Hosted Payment Page, backend-only API-secret, statusopslag og verificeret
  charge. Takeaway har ingen separat Nets-integration.
- **Rationale**: Fælles payment service forhindrer dobbelt implementation. Bestilling sættes kun
  `paid` i samme transaktion som verificeret betaling; ordre- og betalingsstatus holdes adskilt.
- **Alternatives considered**: Indlejret checkout (Checkout.js) – mere frontend-arbejde og
  sværere i en PWA på iPhone. Stole på webhook-indholdet – opfylder ikke C2's krav om
  verificering hos Nets.
- **Kilde/status**: Officiel dokumentation er linket i fase 1 R1; kontoafhængige endpoint-, webhook-
  og return URL-indstillinger er endnu ikke afprøvet.

## R2. Kort, Apple Pay og MobilePay i testmiljøet (C7)

| Metode | Nets testmiljø | Simulation | Senere |
|---|---|---|---|
| Kort | Hosted testkortbetaling, når konto er sat op | FakePaymentGateway til test/offline-demo | Produktion kræver aftale |
| MobilePay | Kun hvis virksomhed/udbyder aktiverer | Kun eksplicit mærket Fake-flow | Mulig efter aktivering |
| Apple Pay | Ikke forudsat eller leverance | Kun eksplicit mærket Fake-flow | Mulig efter aktivering |

- **Decision**: Nets-testkort er eneste eksterne testgatewaybetaling i scope. Wallet-metoder er
  kun fremtidige muligheder; ingen wallet-simulation aktiveres implicit. API/database viser
  `paymentGateway=nets_test|fake`, adskilt fra `methodSimulated`.
- **Rationale**: Et testkort må ikke præsenteres som en rigtig walletbetaling.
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
  afhentningstid for dagen er slut, til `not_collected`, (b) forsøger at annullere `pending`
  betalinger ældre end 15 minutter. Kun verificeret annullering/udløb sætter `failed/expired` og
  bestillingen `failed`; ukendt providerresultat forbliver pending til afstemning. Jobbet er idempotent.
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

## Feedback 10. december 2026: takeaway

Virksomheden har oplyst, at takeaway er dagens ret fremstillet i kantinen i den valgte HUB1, HUB2 eller HUB3. Den er ikke knyttet til særskilte madboder. Virksomheden har endnu ikke leveret pris, afhentningstid eller bestillingsfrist. POC-værdierne er fiktive og konfigurerbare, og må ikke opfattes som virksomhedens priser eller åbningstider. Den eksisterende serververificerede Nets Sandbox-/Fake-betalingsarkitektur genbruges; kun verificerede bestillinger vises til køkkenet.
