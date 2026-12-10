# Trintælling (FR-010, SC-001)

**Task**: T059 · **Dato**: 2026-12-09 · **Version**: US1 (før betalingsskærmen i US2)

## Definition (spec, FR-010)

Et trin er én skærm. Handlinger på samme skærm tælles som ét trin. Profil, login og valg af
standard-HUB sker før første køb og tælles ikke med. Betalingsbekræftelsen og betalingsskærmen
vises automatisk bagefter og tælles heller ikke med.

Kravet er **højst 3 trin** fra åbning af appen til betalingsbekræftelsen.

## Optælling pr. metode

Optællingen bygger på skærmene i `frontend/app/(guest)/`, og forløbene er kørt mod API'et gennem
nginx (`http://localhost:8080`). Kortbetaling afventer Nets' testnøgler (T058), så skærm 3 for
kort er talt ud fra koden og ikke afprøvet mod Nets endnu.

| Trin | Skærm (fil) | Kort (Nets testmiljø) | MobilePay (simuleret) | Apple Pay (simuleret) |
|---|---|---|---|---|
| 1 | Forsiden `(guest)/index.tsx` | Tryk på "Frokost – Kantinen · 61,90 kr." | Samme | Samme |
| 2 | Metode og pris `(guest)/lunch/[salesPointId].tsx` | Vælg "Kort", tryk "Betal 61,90 kr." | Vælg "MobilePay (simuleret)", tryk "Betal" | Vælg "Apple Pay (simuleret)", tryk "Betal" |
| 3 | Betalingssiden `(guest)/pay/[purchaseId].tsx` eller `(guest)/simulated/[id].tsx` | Kortnummer, udløbsdato og CVC i Nets' formular (kopieret fra "Testkort fra Nets"), godkend | Mobilnummer eller "Brug testnummer", "Send" og "Swipe for at betale" | To tryk på arket eller "Godkend med Face ID" |
| – | Retur-siden `(guest)/lunch/return.tsx` | Vises automatisk: "Betalingen afventer bekræftelse" og derefter "Betalt – Testbetaling" | Samme | Samme |
| **I alt** | | **3 trin** | **3 trin** | **3 trin** |

## Resultat

Alle tre metoder holder sig inden for 3 trin (FR-010, SC-001).

- Retur-siden er ikke et trin. Den åbner automatisk og kræver ingen handling fra gæsten, når
  betalingen bliver bekræftet inden for 30 sekunder.
- Har gæsten allerede en afventende frokostbetaling, viser trin 2 "Fortsæt betalingen" og
  "Annullér" i stedet for "Betal" (FR-014). Det er en undtagelse og ikke en del af det normale
  forløb.
- I US2 (T066) åbner retur-siden betalingsskærmen automatisk ved `confirmed`. Det ændrer ikke
  antallet af trin.

## Skal gentages

- Når T058 er gennemført, tælles kortforløbet igen mod Nets' testmiljø.
- På iPhone gennem HTTPS-tunnelen (T099).

## Takeaway (fase 2 T034; FR-008, SC-001)

**Dato**: 2026-12-10. Samme definition som ovenfor, men forsiden tælles med (spec2.md FR-008).
Kravet er **højst 4 skærme** fra forsiden til en bekræftet bestilling. Ordrebekræftelsen åbnes
automatisk af retur-siden og tælles ikke med.

| Trin | Skærm (fil) | Kort (Nets testmiljø) | MobilePay (simuleret) | Apple Pay (simuleret) |
|---|---|---|---|---|
| 1 | Forsiden `(guest)/index.tsx` | Tryk på "Takeaway – bestil aftensmad" | Samme | Samme |
| 2 | Menu og kurv `(guest)/takeaway/index.tsx` | Første ledige afhentning er forvalgt ("HUB1 Kantinen · i dag · 15.00"); vælg retter med +, tryk "Gå til betaling" | Samme | Samme |
| 3 | Betaling `(guest)/takeaway/pay.tsx` | Vælg "Kort", tryk "Betal 120,00 kr." | Vælg "MobilePay (simuleret)", tryk "Betal" | Vælg "Apple Pay (simuleret)", tryk "Betal" |
| 4 | Betalingssiden `(guest)/takeaway/card/[orderId].tsx` eller fase 1's `(guest)/simulated/[id].tsx` | Kortnummer, udløb og CVC i Nets' formular | Mobilnummer, "Send" og "Swipe for at betale" | "Betal med Face ID" på telefonen eller "Åbn på denne enhed" |
| – | Retur-siden `(guest)/takeaway/return.tsx` → `(guest)/takeaway/orders/[orderId].tsx` | Vises automatisk: "Betalingen afventer bekræftelse" og derefter ordrebekræftelsen med T-nummer | Samme | Samme |
| **I alt** | | **4 skærme** | **4 skærme** | **4 skærme** |

Resultat: Alle tre metoder holder sig inden for 4 skærme. Ønsker gæsten et andet sted eller
tidspunkt, åbnes valget med "Skift" på skærm 2; det er ikke en ny skærm. Forløbet med simuleret
Apple Pay er kørt mod API'et gennem nginx, og ordrebekræftelsen (T-001) og køkkenets oversigt er
tjekket i headless Chrome. Kort i Nets' testmiljø er talt ud fra koden (samme kortside som frokost).
