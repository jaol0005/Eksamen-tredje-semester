# Feature Specification: Fase 2 – Takeaway med forudbetaling og afhentningstidspunkt

**Feature Branch**: `002-takeaway` (arbejdet sker på `Kena`)
**Created**: 2026-12-07
**Updated**: 2026-12-09 (skrevet forfra med `/speckit-specify` ud fra constitution versionsforslag 2.0.0 og fase 1's spec fra 2026-12-09)
**Status**: Draft
**Constitution**: versionsforslag 2.0.0 (afventer gruppens godkendelse; senest vedtagne version er 1.0.0)
**Input**: User description: "Fase 2 – Takeaway med forudbetaling og afhentningstidspunkt. Gæsten
bestiller en eller flere takeaway-retter, vælger afhentnings-HUB, -dag og -tidspunkt og betaler
med kort, Apple Pay eller MobilePay med samme profil og samme betaling via Nets som i fase 1, uden
saldo og uden egen betalingsløsning. Når betalingen er verificeret hos Nets, viser appen en
ordrebekræftelse med ordrenummer, retter, afhentningssted og -tidspunkt. Kun betalte bestillinger
sendes til køkkenet, og én betaling giver højst én takeaway-bestilling. Personale ser en oversigt
over betalte bestillinger pr. HUB og afhentningstidspunkt og kan opdatere deres status. Prisen
beregnes på serveren. Bestillinger registreres med HUB, salgssted, gæstetype, betalingsmetode,
beløb, tidspunkt (UTC), Kilde og Testbetaling."

> **Om kildegrundlaget:** Kildefilerne (interviewnoter, kassedata, `Prisoversigt.xlsx` og
> gap-analysen) var ikke vedhæftet, da spec'en blev skrevet forfra den 9/12-2026. Stierne i
> prompten var pladsholdere. Tal og citater er overtaget fra den tidligere version af spec'en
> (2026-12-07), fra research for fase 2 (2026-12-07) og fra constitution. Gruppen SKAL tjekke
> faktaboksen mod kassedataene ved review.

---

## Kildenøgle (constitution princip 1)

Hver user story og hvert funktionelt krav har en henvisning til sin kilde. Krav, der kun følger
af en regel i constitution, henviser til princippet (fx **C2**), men løser stadig et dokumenteret
problem. En funktion uden kilde er ikke taget med.

| Nøgle | Kilde |
| --- | --- |
| **PF** | Problemformuleringen (constitution, afsnittet "Problemformulering") |
| **INT** | Interview med Martine og Katrine, HUB1, 26/11-2026. Om takeaway: den er svær at snyde med, fordi den er forudbetalt. Værdien ligger i bestilling og planlægning og ikke i betalingskontrol (også constitution princip 1) |
| **KD-TA** | Takeaway i Madkastellets kassedata sep–okt 2026: `HUB2 Kantinen`-filerne med arkene *PLU rapport Take Away Specialities*, *Take Away Varegruppe rapport* og *Finans rapport*. Se faktaboksen |
| **KD-PRIS** | `Prisoversigt.xlsx`: "Take away" 40 kr. pr. stk. inkl. moms |
| **GAP G4, G6** | Gap-analysen: G4 ingen data om bortfald, G6 ingen samlet styring på tværs af HUB'er |
| **AFG** | Constitution, afsnittet "Afgrænsning", fase 2 |
| **001** | Spec for fase 1 (`.specify/memory/spec.md`, 2026-12-09). Profil, gæstetype, betaling og import genbruges herfra. Fx betyder **001 FR-011** krav FR-011 i fase 1 |
| **C1–C12** | Principperne i constitution versionsforslag 2.0.0 |

Tal fra interviewet er **Madkastellets estimater** (C5).

> **Faktaboks KD-TA (Madkastellets kassedata sep–okt 2026)**
>
> | | September 2026 | Oktober 2026 |
> | --- | --- | --- |
> | Solgte stk. | 1.128 (heraf 4 kager) | 1.000 |
> | Omsætning inkl. moms | 45.100 kr. | 40.000 kr. |
> | Bestillinger (onlinebetalinger) | 514 | 454 |
> | Stk. pr. bestilling | ca. 2,2 | ca. 2,2 |
> | Pr. åbningsdag (22 hverdage) | ca. 51 stk. og 23 bestillinger | ca. 45 stk. og 21 bestillinger |
>
> - **Produkter (10 varer):** *Dagens varme ret* og *Dagens vegetarret* for hver af HUB1, HUB2
>   og HUB3 (6 varer), specialiteterne *Globetrotter*, *Sprout* og *Homebound* og *Dagens kage*.
>   Fordelingen pr. vare står i arket *PLU rapport Take Away Specialities* og tilføjes ved review.
> - **Pris:** 40 kr. pr. stk. (KD-PRIS). September: 1.127 × 40 kr. + én kage til 20 kr. = 45.100
>   kr.
> - **Betaling i dag:** Takeaway sælges online og betales forud via QuickPay (betalingsformerne
>   `QP_dankort`, `QP_visa`, `QP_mastercard` og `QP_mastercard-debet` i *Finans rapport*).
> - **Bogføring:** Alt takeaway bogføres i dag i **HUB2 Kantinens** kasse under varegruppen
>   *Møde og Konference Mad*, også retter, der hentes i HUB1 og HUB3. Afhentnings-HUB'en kan kun
>   ses i varetitlen, og specialiteterne og kagen har ingen HUB.

---

## Hvad fase 2 løser, og hvad den ikke løser

Takeaway er allerede forudbetalt og svær at snyde med (INT). Fase 2 handler derfor ikke om
betalingskontrol, men om bestilling og planlægning. Køkkenet får en oversigt over betalte
bestillinger og det samlede antal pr. ret, og ledelsen får takeaway-data pr. HUB.

| Problem fra analysen | Kilde | Fase 2 | Grad |
| --- | --- | --- | --- |
| Værdien ligger i bestilling og planlægning | INT, C1 | Gæsten vælger dag og tidspunkt på forhånd; køkkenet ser betalte bestillinger og en produktionsliste | Ja |
| Takeaway er forudbetalt og skal blive ved med at være det | INT, KD-TA | Kun bestillinger med en verificeret betaling sendes til køkkenet | Ja |
| Det skal være nemt for gæsten | PF | Samme profil og betaling som frokost og et fast højeste antal trin | Ja |
| Uden ekstra personale | PF | Bestillinger kommer selv ind i oversigten; ingen indtastning | Ja |
| Takeaway bogføres i HUB2 som mødemad, så HUB'en kan ikke ses | KD-TA, GAP G6 | Appens bestillinger har HUB og salgssted; historiske data får HUB fra varetitlen, hvor den står | Delvist |
| Ingen data om, hvad der ikke bliver hentet | GAP G4 | Status "Udleveret" og "Ikke afhentet" | Ja |
| Køb skal kunne fordeles på medarbejdere og gæster | PF | Bekræftet gæstetype på hver bestilling | Ja |

**Det løser fase 2 ikke:**

- Historiske takeaway-salg har ingen gæstetype, og specialiteterne og kagen har ingen HUB. De
  vises som "Ukendt".
- Gæster, der bestiller uden appen (fx via den nuværende webshop), er ikke med i appens data.
- Personalet kan ikke annullere eller refundere en betalt bestilling i appen.

---

## User Scenarios & Testing *(mandatory)*

> MVP'en for fase 2 er User Story 1 og 2 tilsammen: en gæst kan bestille og betale takeaway til
> et afhentningstidspunkt, og køkkenet ser kun de bestillinger, der er betalt. Hver historie kan
> testes for sig med testdata fra opstarten (C10).

### User Story 1 – Gæsten bestiller og betaler takeaway til et afhentningstidspunkt (Priority: P1)

En logget ind gæst åbner takeaway, lægger en eller flere retter i kurven, vælger afhentnings-HUB,
-dag og -tidspunkt og betaler med kort, MobilePay eller Apple Pay på samme måde som frokost i fase
1. Når backenden har verificeret betalingen, viser appen en ordrebekræftelse med ordrenummer,
retter, afhentningssted og -tidspunkt. Der er ingen saldo.

**Kilder:** INT (værdien ligger i bestilling og planlægning; takeaway er forudbetalt), KD-TA
(onlinebestilling med forudbetaling, ca. 2,2 retter pr. bestilling), PF ("nemt for gæsterne at
betale"), AFG, 001 (profil og betaling), C2, C4, C8.

**Why this priority**: Uden bestilling og betaling er der ingen takeaway. At gæsten vælger et
afhentningstidspunkt på forhånd, er det, der gør det muligt for køkkenet at planlægge.

**Independent Test**: Log ind som testgæst, bestil to forskellige retter til et ledigt
tidspunkt, betal med Nets' godkendte testkort, og se ordrebekræftelsen. Afvis og annullér en
betaling, og se, at der ikke oprettes en betalt bestilling.

**Acceptance Scenarios**:

1. **Given** en logget ind gæst med en standard-HUB, **When** gæsten vælger retter og antal, et
   ledigt afhentningstidspunkt og en betalingsmetode, udfylder og godkender betalingen, og
   backenden har verificeret den, **Then** viser appen en ordrebekræftelse med "Testbetaling",
   ordrenummer, retter og antal, beløb, afhentningssted og afhentningstidspunkt i dansk tid. Det
   sker på højst 4 trin (FR-008).
2. **Given** en gæst er i gang med at betale, **When** betalingen afvises eller annulleres,
   **Then** vises ingen ordrebekræftelse, bestillingen sendes ikke til køkkenet, og gæsten får at
   vide, hvad der gik galt, og hvad gæsten kan gøre nu.
3. **Given** klienten melder, at betalingen er gennemført, men backenden har ikke verificeret den,
   **When** gæsten venter, **Then** viser appen, at betalingen afventer bekræftelse, og
   bestillingen vises ikke for køkkenet.
4. **Given** den samme betaling bekræftes flere gange eller samtidigt, **When** backenden
   behandler bekræftelserne, **Then** findes der præcis én betalingsbekræftelse og én betalt
   takeaway-bestilling.
5. **Given** bestillingsfristen for en dag er overskredet, eller et tidspunkt er passeret,
   **When** gæsten vælger afhentning, **Then** kan tidspunktet ikke vælges, og appen viser de
   tidspunkter, der stadig kan vælges.
6. **Given** en ret er deaktiveret eller udsolgt den valgte dag, **When** gæsten ser menuen eller
   sender en bestilling med retten, **Then** kan retten ikke vælges, og serveren afviser
   bestillingen før betalingen.
7. **Given** gæsten betaler med simuleret MobilePay eller Apple Pay, **When** bestillingen
   bekræftes, **Then** står den tydeligt som "Simuleret" og "Testbetaling" i appen og i data
   (001 FR-017, FR-017a).
8. **Given** gæsten har bestilt, **When** gæsten åbner appen igen senere, **Then** kan gæsten se
   sine kommende og tidligere bestillinger med status og åbne ordrebekræftelsen igen.

---

### User Story 2 – Køkkenet ser betalte bestillinger og kan planlægge (Priority: P1)

Personalet åbner takeaway-oversigten for en HUB og en dag. Oversigten viser kun betalte
bestillinger, grupperet efter afhentningstidspunkt, og det samlede antal pr. ret, så køkkenet
ved, hvor meget der skal laves. Nye betalte bestillinger dukker op af sig selv.

**Kilder:** INT (værdien ligger i planlægning), KD-TA (ca. 51 retter pr. dag fordelt på 10
varer og 3 HUB'er), PF ("uden ekstra personale"), AFG ("køkkenet får en oversigt over betalte
bestillinger"), C2, C7.

**Why this priority**: Oversigten er det, køkkenet får ud af takeaway. Uden den skal nogen
stadig samle bestillingerne manuelt.

**Independent Test**: Opret tre bestillinger til to tidspunkter (to betalte og én afvist), log
ind som personale, og se, at kun de to betalte vises med den rigtige sum pr. ret.

**Acceptance Scenarios**:

1. **Given** betalte bestillinger til i dag i HUB2, **When** personalet åbner oversigten for HUB2
   og i dag, **Then** vises hver bestilling med ordrenummer, gæstens navn, retter og antal og
   status, grupperet og sorteret efter afhentningstidspunkt.
2. **Given** den samme oversigt, **When** personalet ser produktionslisten, **Then** vises det
   samlede antal af hver ret for dagen og for hvert afhentningstidspunkt.
3. **Given** en betaling, der afventer, er afvist, annulleret eller udløbet, **When** personalet
   åbner oversigten, **Then** vises bestillingen ikke.
4. **Given** personalet har oversigten åben, **When** en gæst betaler en ny bestilling til den
   viste dag, **Then** vises bestillingen inden for 30 sekunder uden manuel genindlæsning.
5. **Given** personalet vælger en kommende dag, **When** oversigten åbnes, **Then** vises de
   betalte bestillinger til den dag, så køkkenet kan planlægge.
6. **Given** en gæst eller en bruger uden gyldigt login, **When** brugeren forsøger at åbne
   oversigten, **Then** afvises forsøget som forkert rolle (403) eller manglende login (401).

---

### User Story 3 – Personalet opdaterer status og markerer udsolgte retter (Priority: P2)

Personalet markerer en bestilling som klar, når den er pakket, og som udleveret, når gæsten henter
den og viser ordrebekræftelsen. Gæsten ser status i appen. Bestillinger, der ikke bliver hentet,
får status "Ikke afhentet". Personalet kan markere en ret som udsolgt for en dag, så nye
bestillinger ikke kan vælge den.

**Kilder:** C7 (personale kan se og opdatere takeaway-bestillinger), GAP G4 (ingen data om
bortfald), INT (planlægning), C4.

**Why this priority**: Status gør det let at finde den rigtige pose og viser, hvor meget der ikke
bliver hentet. Takeaway kan bruges uden den, fordi betalingen allerede er sikret.

**Independent Test**: Markér en betalt bestilling som klar og derefter som udleveret, og se, at
status skifter i oversigten og hos gæsten. Markér en ret som udsolgt, og se, at den ikke kan
vælges i menuen.

**Acceptance Scenarios**:

1. **Given** en betalt bestilling, **When** personalet markerer den som klar, **Then** skifter
   status til "Klar til afhentning" i oversigten og hos gæsten.
2. **Given** en betalt eller klar bestilling, **When** personalet finder den ud fra
   ordrenummeret eller navnet og markerer den som udleveret, **Then** skifter status til
   "Udleveret" med tidspunkt.
3. **Given** en bestilling, der allerede er udleveret, **When** personalet markerer den som
   udleveret igen, eller to personaler gør det samtidigt, **Then** registreres højst én
   udlevering, og den anden får beskeden "Allerede udleveret".
4. **Given** personalet har markeret en bestilling som udleveret ved en fejl, **When** personalet
   fortryder markeringen samme dag, **Then** får bestillingen sin tidligere status ("Betalt"
   eller "Klar til afhentning") igen uden udleveringstidspunkt. Dagen efter kan markeringen ikke
   fortrydes.
5. **Given** en betalt eller klar bestilling, hvor gæsten kommer efter afhentningstidsrummet,
   **When** personalet markerer den som udleveret før midnat dansk tid, **Then** registreres
   udleveringen som normalt. **Given** bestillingen stadig ikke er udleveret kl. 00.00 dansk tid,
   **Then** får den status "Ikke afhentet", kan ikke længere udleveres i appen og kan skelnes fra
   udleverede bestillinger i datagrundlaget.
6. **Given** personalet markerer en ret som udsolgt for i dag på et salgssted, **When** en gæst
   ser menuen, **Then** kan retten ikke vælges i dag. Betalte bestillinger med retten er uændrede.

---

### User Story 4 – Admin vedligeholder takeaway-retter, priser og afhentningstider (Priority: P3)

Admin vedligeholder takeaway-retterne og deres priser pr. gæstetype, hvilke salgssteder der
udleverer takeaway, afhentningstiderne og bestillingsfristen. Det sker i den samme
stamdata-administration som i fase 1.

**Kilder:** KD-TA (retter pr. HUB og specialiteter), KD-PRIS, GAP G6, AFG (administration kun til
stamdata), 001 FR-026, C7.

**Why this priority**: Løsningen kan køre på testdata fra opstarten (C10), men Madkastellet skal
selv kunne skifte retter, priser og tider uden en udvikler.

**Independent Test**: Log ind som admin, deaktivér en ret og ændr afhentningstiderne for HUB3, og
se, at næste bestilling bruger de nye stamdata, mens tidligere bestillinger er uændrede.

**Acceptance Scenarios**:

1. **Given** en admin, **When** admin opretter, ændrer eller deaktiverer en takeaway-ret eller dens
   pris pr. gæstetype, **Then** bruges ændringen ved næste bestilling, og tidligere bestillinger
   beholder deres retter og beløb.
2. **Given** en admin, **When** admin ændrer afhentningstider eller bestillingsfrist for et
   salgssted, **Then** kan gæsten kun vælge de nye tider ved næste bestilling, og betalte
   bestillinger beholder deres tidspunkt.
3. **Given** en gæst eller en bruger med rollen Personale, **When** brugeren forsøger at ændre
   takeaway-stamdata, **Then** afvises forsøget som forkert rolle (403).

---

### User Story 5 – Takeaway indgår i datagrundlaget til Tableau (Priority: P3)

Appens takeaway-bestillinger registreres med de samme oplysninger som frokost plus
afhentningstidspunkt, status og en linje pr. ret. De historiske takeaway-salg fra kassedataene
importeres og kan skelnes fra frokost og fra mødemad.

**Kilder:** PF ("datagrundlag, der viser køb fordelt på medarbejdere og gæster"), KD-TA (takeaway
bogføres i HUB2 under *Møde og Konference Mad*), GAP G4, G6, 001 FR-029–FR-034, C5, C6.

**Why this priority**: I dag kan ledelsen ikke se, hvilken HUB takeaway hentes i, eller hvor meget
der købes af medarbejdere og gæster. Det kræver, at User Story 1 registrerer data.

**Independent Test**: Gennemfør testbestillinger i to HUB'er, importér kassedataene for
september, og åbn udtrækket. Appens takeaway har HUB og gæstetype, og de historiske salg står som
takeaway og ikke som mødemad.

**Acceptance Scenarios**:

1. **Given** en betalt takeaway-bestilling, **When** den registreres, **Then** har den HUB,
   salgssted, gæstetype, betalingsmetode, betalingskanal, beløb, bestillingstidspunkt,
   afhentningstidspunkt, status, Kilde = App og Testbetaling = Ja, og hver ret er en linje med
   antal og beløb.
2. **Given** kassedataenes takeaway-linjer, **When** de importeres, **Then** er de markeret som
   takeaway, afhentnings-HUB'en er udledt af varetitlen, hvor den står, og ellers "Ukendt", og
   gæstetypen er "Ukendt".
3. **Given** de importerede septemberdata, **When** takeaway summeres, **Then** viser de 1.128
   stk. og 45.100 kr. inkl. moms, og ingen takeaway tælles også som frokost.
4. **Given** Tableaus adgang til data, **When** Tableau forsøger at skrive, **Then** afvises det.

---

### Edge Cases

- **Bestilling efter fristen**: Dage og tidspunkter efter bestillingsfristen kan ikke vælges, og
  serveren afviser dem, også hvis klienten sender dem (FR-006).
- **Fristen passerer, mens gæsten betaler**: Bestillingen beholder sit tidspunkt, hvis den blev
  oprettet før fristen, og betalingen bekræftes, før betalingen udløber (001: 15 minutter). Ellers
  udløber betalingen, og bestillingen sendes ikke til køkkenet (C2).
- **Udsolgt eller deaktiveret ret**: Retten kan ikke vælges. Ligger den i kurven, afviser serveren
  bestillingen før betalingen og beder gæsten fjerne retten. Betalte bestillinger med retten er
  uændrede, og køkkenet laver dem.
- **Afhentningstidspunktet er passeret**: Tidspunktet kan ikke vælges. Passerer det, mens en
  betaling afventer, gælder samme regel som ved fristen.
- **Gentagne eller samtidige bekræftelser**: Der gemmes præcis én betalingsbekræftelse og højst
  én betalt takeaway-bestilling (C2, C11).
- **Nets svarer ikke**: Bestillingen afventer betaling, vises ikke for køkkenet, og gæsten bliver
  ikke trukket to gange ved at prøve igen. Backenden spørger igen, indtil betalingen er afgjort
  (001 FR-014, C10).
- **Fejl midt i bekræftelsen**: Hele ændringen af betaling og bestilling rulles tilbage. Der
  findes aldrig en betalt bestilling uden en bekræftet betaling (C9).
- **Bestillingen bliver ikke hentet**: Kommer gæsten efter afhentningstidsrummet, kan personalet
  stadig udlevere bestillingen til og med kl. 23.59.59 dansk tid på afhentningsdagen. Kl. 00.00
  får den status "Ikke afhentet" og bortfalder uden refusion, ligesom en frokost, der ikke hentes
  (001 FR-021). Den tæller med i datagrundlaget som ikke afhentet (GAP G4).
- **Skiftet til vintertid den 25. oktober 2026**: Et afhentningstidspunkt kl. 16.00 dansk tid
  gemmes som 14.00 UTC før skiftet og 15.00 UTC efter skiftet og vises som kl. 16.00 begge gange.
  Fristen og "i dag" følger den danske dato (C5).
- **Prisen ændres, mens gæsten bestiller**: Beløbet låses, når bestillingen oprettes før
  betalingen. En senere prisændring ændrer det ikke (C5).
- **Gæstetypen bekræftes, mens en betaling afventer**: Bestillingen beholder den gæstetype og det
  beløb, den blev oprettet med (001 FR-008).
- **Klienten sender en pris, en gæstetype eller et beløb**: Bestillingen afvises som ugyldigt
  input, og der oprettes ingen betaling (C5, C7).
- **Salgsstedet holder lukket den valgte dag**: Dagen kan ikke vælges.
- **Admin slår takeaway fra for et salgssted med betalte bestillinger**: Salgsstedet kan ikke
  vælges ved nye bestillinger. Betalte bestillinger beholder deres salgssted og tidspunkt og vises
  stadig i køkkenets oversigt (FR-025).
- **Gæsten vil annullere eller ændre en betalt bestilling**: Det kan ikke ske i appen i fase 2.
  Gæsten kontakter kantinen (se "Uden for omfanget").
- **Gæst uden smartphone**: Bestiller takeaway som i dag uden appen. Fase 2 giver ikke personalet
  en ny opgave for disse gæster.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Profil, gæstetype og betaling (genbrugt fra fase 1)

- **FR-001**: Takeaway SKAL bruge den samme profil, standard-HUB og bekræftede gæstetype som
  frokost (001 FR-001–FR-005a). Gæsten skal ikke oprette en ny profil. *Kilde: AFG, 001, C8.*
- **FR-002**: Takeaway SKAL betales med den samme betaling som frokost (001 FR-009–FR-017a): kort
  i Nets' testmiljø, MobilePay i Nets' testmiljø eller simuleret og Apple Pay simuleret, med de
  samme regler for verificering, testmiljø-bannere og "Simuleret". Takeaway MÅ IKKE have sin egen
  betalingsløsning, saldo eller wallet. *Kilde: AFG, KD-TA (forudbetaling i dag), C7, C8.*

#### Menu og bestilling

- **FR-003**: Gæsten SKAL kunne se takeaway-menuen for sin standard-HUB eller en anden valgt HUB
  med navn, beskrivelse og pris for gæstens bekræftede gæstetype. Retter, der er deaktiveret eller
  udsolgt den valgte dag, SKAL vises som ikke tilgængelige. *Kilde: KD-TA (retter pr. HUB og
  specialiteter), KD-PRIS, C5.*
- **FR-004**: Gæsten SKAL kunne lægge flere retter og flere stk. af samme ret i én bestilling.
  *Kilde: KD-TA (ca. 2,2 stk. pr. bestilling).*
- **FR-005**: Gæsten SKAL vælge afhentnings-HUB og -salgssted, afhentningsdag og
  afhentningstidspunkt blandt de salgssteder, admin har slået takeaway til for (FR-025), og de
  tider, admin har sat for salgsstedet. En HUB uden et takeaway-salgssted kan ikke vælges. Har en
  HUB flere takeaway-salgssteder, vælger gæsten ét af dem. Afhentningstiderne er
  intervaller på 15 minutter i et tidsrum, som admin sætter pr. salgssted (testdata: kl.
  15.00–17.00, dvs. 8 tidspunkter fra 15.00 til 16.45). *Kilde: INT (værdien ligger i bestilling
  og planlægning), AFG ("vælger et afhentningstidspunkt"), Clarifications 2026-12-09.*
- **FR-006**: Gæsten SKAL kunne bestille til i dag og til senere åbningsdage inden for
  bestillingshorisonten. Et tidspunkt, der er passeret, eller en dag, hvor bestillingsfristen er
  overskredet, MÅ IKKE kunne vælges, og serveren SKAL afvise dem, også hvis klienten sender dem.
  Bestillingsfristen er kl. 14.00 dansk tid samme dag som afhentningen, og horisonten er 5
  åbningsdage frem (i dag medregnet). Admin kan ændre begge pr. salgssted (FR-026). *Kilde: INT
  (planlægning), C7 (input valideres på serveren), Clarifications 2026-12-09.*
- **FR-007**: En bestilling SKAL afvises før betalingen, hvis den indeholder en ret, der er
  deaktiveret, udsolgt den valgte dag eller ikke udleveres på det valgte salgssted. *Kilde: INT
  (planlægning), C7.*
- **FR-008**: En logget ind gæst med en standard-HUB SKAL kunne nå fra åbning af appen til en
  bekræftet takeaway-bestilling på **højst 4 trin**:
  1. Tryk på "Takeaway" på forsiden.
  2. Vælg retter og antal på takeaway-menuen. Det første ledige tidspunkt på standard-HUB'ens
     salgssted er forvalgt øverst. "Skift" åbner valget af afhentningssted, -dag og -tidspunkt på
     samme skærm.
  3. Se overblikket med den samlede pris, vælg betalingsmetode, og tryk "Betal".
  4. Udfyld betalingsoplysningerne, og godkend betalingen (001 FR-017a).

  Et trin er én skærm, og forsiden tælles med, som i fase 1 (001 FR-010). Ordrebekræftelsen
  vises derefter automatisk.
  Oprettelse af profil, login og valg af standard-HUB tælles ikke med. *Kilde: PF ("nemt for
  gæsterne at betale"), C4.*

#### Pris og betaling

- **FR-009**: Serveren SKAL beregne prisen for hver ret og den samlede pris ud fra gæstens
  bekræftede gæstetype og de priser, der gælder, når bestillingen oprettes. Interne og eksterne
  gæster betaler samme pris, 40 kr. pr. stk. (KD-PRIS). Prisen gemmes alligevel pr. gæstetype, så
  Madkastellet kan indføre en intern pris uden en ændring i systemet, og gæstetypen registreres på
  hver bestilling (FR-028). *Kilde: KD-PRIS, C5, C7, Clarifications 2026-12-09.*
- **FR-010**: Pris, beløb og gæstetype MÅ IKKE kunne vælges eller sendes fra klienten. En
  bestilling, der indeholder dem, SKAL afvises som ugyldigt input, og der oprettes ingen betaling.
  Beløbet og gæstetypen SKAL låses, når bestillingen oprettes. *Kilde: C5, C7, 001 FR-007–FR-008.*
- **FR-011**: En takeaway-bestilling SKAL først registreres som betalt, når backenden har
  verificeret betalingen hos Nets, eller for en simuleret metode hos den simulerede gateway, og
  knyttet bekræftelsen til den rigtige betaling med samme reference og beløb. En besked fra
  klienten er ikke nok. *Kilde: C2, 001 FR-011.*
- **FR-012**: En afvist, afventende, annulleret eller udløbet betaling MÅ IKKE give en
  ordrebekræftelse og MÅ IKKE sendes til køkkenet. *Kilde: C2.*
- **FR-013**: Gentagne og samtidige bekræftelser af den samme betaling SKAL give præcis én gemt
  betalingsbekræftelse og højst én betalt takeaway-bestilling. Én betaling hører til præcis én
  bestilling. *Kilde: C2, C11.*
- **FR-014**: Betalingens bekræftelse og bestillingens skift til betalt SKAL ske samtidig, så der
  aldrig findes en betalt bestilling uden en bekræftet betaling eller omvendt. En fejl undervejs
  SKAL rulle begge tilbage. *Kilde: C9.*
- **FR-015**: Svarer Nets eller databasen ikke inden for tidsgrænsen, SKAL bestillingen afvente
  betaling uden at blive vist for køkkenet, og et nyt forsøg MÅ IKKE trække gæsten to gange. En
  betaling, der ikke er afgjort inden for 15 minutter, udløber (001 FR-014). *Kilde: C2, C10.*

#### Ordrebekræftelse og gæstens oversigt

- **FR-016**: Efter en bekræftet betaling SKAL appen vise en ordrebekræftelse med "Testbetaling"
  (og "Simuleret" ved en simuleret metode), ordrenummer, retter og antal, beløb, afhentningssted
  og afhentningsdag og -tidspunkt i dansk tid. Ordrenummeret SKAL være kort nok til at blive sagt
  eller læst højt ved afhentning. *Kilde: AFG, C3 (digital bekræftelse), C4, C7.*
- **FR-017**: Gæsten SKAL kunne se sine kommende og tidligere takeaway-bestillinger med status
  ("Afventer betaling", "Betalt", "Klar til afhentning", "Udleveret", "Ikke afhentet" eller "Ikke
  gennemført") og åbne ordrebekræftelsen igen for betalte bestillinger. "Ikke gennemført" bruges,
  når betalingen er afvist, annulleret eller udløbet, og viser ingen ordrebekræftelse. *Kilde: INT
  (planlægning), C2, C4.*
- **FR-018**: Afhentning MÅ IKKE kræve scanning. Personalet finder bestillingen ud fra
  ordrenummer eller navn. *Kilde: INT (takeaway er svær at snyde med), AFG (QR-scanning er en
  senere udvidelse), C3.*

#### Køkkenets oversigt og status

- **FR-019**: Personale SKAL kunne åbne en oversigt over betalte takeaway-bestillinger for en
  valgt HUB og dag, grupperet og sorteret efter afhentningstidspunkt, med ordrenummer, gæstens
  navn, retter og antal og status. Oversigten MÅ IKKE vise bestillinger, hvis betaling ikke er
  bekræftet. *Kilde: AFG, INT (planlægning), C2, C7.*
- **FR-020**: Oversigten SKAL vise det samlede antal af hver ret for dagen og for hvert
  afhentningstidspunkt (produktionsliste). *Kilde: INT (planlægning), KD-TA (10 varer i 3 HUB'er).*
- **FR-021**: En ny betalt bestilling til den viste dag SKAL dukke op i en åben oversigt inden for
  30 sekunder uden manuel genindlæsning og uden, at nogen skal taste den ind. *Kilde: PF ("uden
  ekstra personale"), INT.*
- **FR-022**: Personale SKAL kunne markere en betalt bestilling som "Klar til afhentning" og som
  "Udleveret" med ét tryk hver. "Klar" er valgfri, så en betalt bestilling kan udleveres direkte.
  Personalet SKAL kunne fortryde sin seneste markering samme danske dag som afhentningsdagen.
  Bestillingen får så den status, den havde før, og en fortrudt udlevering fjerner
  udleveringstidspunktet. Andre statusser kan personalet ikke sætte. "Ikke afhentet" sætter
  systemet selv (FR-023). En bestilling SKAL højst have én gældende udlevering, også ved
  samtidige markeringer. *Kilde: C7, GAP G4 (rigtige data om bortfald), C4 (fejltryk på en
  tablet), Clarifications 2026-12-09.*
- **FR-023**: Personalet SKAL kunne udlevere en betalt bestilling til og med kl. 23.59.59 dansk
  tid på afhentningsdagen, også efter afhentningstidsrummet. En bestilling, der ikke er udleveret
  kl. 00.00 dansk tid, SKAL få status "Ikke afhentet", kan ikke længere udleveres i appen og
  bortfalder uden refusion. Den SKAL kunne skelnes fra udleverede bestillinger i
  datagrundlaget. *Kilde: GAP G4, 001 FR-021, C6, Clarifications 2026-12-09.*
- **FR-024**: Personale SKAL kunne markere en takeaway-ret som udsolgt for en dag på et salgssted
  og fjerne markeringen igen. Markeringen gælder kun nye bestillinger. *Kilde: INT (planlægning),
  C7 (personale opdaterer takeaway).*

#### Administration (kun stamdata)

- **FR-025**: Admin SKAL kunne oprette, ændre og deaktivere takeaway-retter med priser pr.
  gæstetype. Admin SKAL på administrationssiden kunne slå takeaway til og fra for hvert salgssted
  og angive, hvilke retter salgsstedet udleverer. Det kan være ingen, ét eller flere salgssteder
  pr. HUB, fx kun ét salgssted i alt eller én kantine i hver HUB. En ændring MÅ IKKE ændre
  salgssted, retter eller beløb på oprettede bestillinger. *Kilde: KD-TA (afhentnings-HUB står kun
  i varetitlen), KD-PRIS, AFG, 001 FR-026, C7, Clarifications 2026-12-09.*
- **FR-026**: Admin SKAL for hvert takeaway-salgssted kunne angive afhentningsdage,
  afhentningstider (FR-005), bestillingsfrist og bestillingshorisont (FR-006). *Kilde: INT
  (planlægning), AFG.*
- **FR-027**: Appen MÅ IKKE indeholde rapporter eller dashboards for takeaway. Rapportering sker
  kun i Tableau. *Kilde: AFG, 001 FR-028.*

#### Data, udtræk og import

- **FR-028**: Hver takeaway-bestilling SKAL registreres med HUB, salgssted, gæstetype (låst ved
  bestillingen), betalingsmetode, betalingskanal, beløb i øre, bestillingstidspunkt,
  afhentningstidspunkt, status, Kilde (App) og Testbetaling (Ja), og hver ret som en linje med
  antal og beløb i øre. Manglende oplysninger registreres som "Ukendt". *Kilde: PF, KD-TA, GAP G6,
  C5, C9.*
- **FR-029**: Tidspunkter SKAL gemmes i UTC og vises i dansk tid. Afhentningsdag, frist og "i dag"
  følger den danske dato. *Kilde: KD (skiftet til vintertid 25/10-2026), C5, 001 FR-030.*
- **FR-030**: Takeaway-data SKAL kunne trækkes ud til Tableau uden manuel bearbejdning, kun med
  læseadgang og i samme udtræk som frokost. Takeaway SKAL kunne skelnes fra frokost, og udleverede
  og ikke afhentede bestillinger SKAL kunne skelnes. *Kilde: PF, GAP G4, C5, C6, 001 FR-032.*
- **FR-031**: Importen af de historiske kassedata (001 FR-031, FR-031a) SKAL også læse
  takeaway-arkene i `HUB2 Kantinen`-filerne og markere takeaway-salg som takeaway, selvom kassen
  har dem under *Møde og Konference Mad*. Afhentnings-HUB'en SKAL udledes af varetitlen, hvor den
  står (fx "Dagens varme ret HUB1"), og ellers registreres som "Ukendt". Gæstetype og
  betalingsmetode registreres som "Ukendt". Et takeaway-salg MÅ IKKE også tælles som frokost.
  *Kilde: KD-TA, GAP G6, C5.*

#### Generelt

- **FR-032**: Adgangen SKAL styres med rollerne fra fase 1: Gæst (bestille og betale), Personale
  (se og opdatere takeaway-bestillinger og markere udsolgte retter) og Admin (stamdata). Manglende
  eller ugyldigt login afvises som manglende login (401), og forkert rolle som forbudt (403).
  *Kilde: C7, 001 FR-003.*
- **FR-033**: Brugerfladen SKAL være på dansk og fungere på mobil, tablet og computer. Køkkenets
  oversigt SKAL kunne bruges på en tablet. Fejlbeskeder SKAL sige, hvad der gik galt, og hvad
  brugeren skal gøre nu. *Kilde: C4.*
- **FR-034**: Takeaway SKAL være et selvstændigt modul, der bygger på de samme brugere, HUB'er,
  salgssteder, produkter, priser og betalinger som frokost, uden at ændre dem. Bestillingerne får
  egne funktioner i det dokumenterede API. *Kilde: C8.*
- **FR-035**: Opslag af takeaway-bestillinger og deres betalingsstatus SKAL svare på under 2
  sekunder for 95 % af kaldene. *Kilde: C4, 001 FR-024.*

### Key Entities *(include if feature involves data)*

Genbruges fra fase 1 uden ny betydning: **Bruger** (`User`), **Lejer** (`Tenant`), **HUB**
(`Hub`), **Salgssted** (`SalesPoint`), **Pris** (`Price`), **Betaling** (`Payment`) og
**Betalingsbekræftelse** (`PaymentConfirmation`).

- **Produkt** (`Product`): får typen takeaway ud over frokost, fx *Dagens varme ret HUB2*,
  *Globetrotter* og *Dagens kage*.
- **Takeaway-salgssted** (`TakeawayOffering`): hvilke takeaway-retter et salgssted udleverer.
- **Afhentningsopsætning** (`TakeawayPickupSettings`): pr. salgssted; afhentningsdage,
  afhentningstider, bestillingsfrist og bestillingshorisont.
- **Udsolgt** (`TakeawaySoldOut`): en ret, et salgssted og en dansk dato, hvor retten er udsolgt.
- **Takeaway-bestilling** (`TakeawayOrder`): én gæsts bestilling til ét salgssted og ét
  afhentningstidspunkt. Har ordrenummer, gæstetype (låst), samlet beløb i øre, status
  (`awaiting_payment`, `paid`, `ready`, `collected`, `not_collected`, `failed`),
  bestillingstidspunkt, afhentningstidspunkt, udleveringstidspunkt og præcis én betaling. Kilde =
  App og Testbetaling = Ja følger af betalingen.
- **Bestillingslinje** (`TakeawayOrderLine`): produkt, antal og stykpris og beløb i øre, låst ved
  bestillingen.
- **Betaling** (`Payment`): som i fase 1, men formålet kan nu være frokost eller takeaway.
- **Historisk kassetransaktion** (`HistoricalSale`): får salgstypen takeaway og en
  afhentnings-HUB, der kan være "Ukendt".

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En logget ind gæst med en standard-HUB kommer fra åbning af appen til en bekræftet
  takeaway-bestilling på højst 4 trin for alle tre betalingsmetoder (tælles i demoforløbet).
  *Kilde: C4.*
- **SC-002**: I de automatiske tests vises 0 bestillinger for køkkenet uden en verificeret
  betaling, og 0 betalinger giver mere end én betalt bestilling, i testene af afvisning,
  annullering, afventende og udløbet status, manglende svar fra Nets og databasen og gentagne og
  samtidige bekræftelser. *Kilde: C2, C11.*
- **SC-003**: En ny betalt bestilling vises i køkkenets åbne oversigt inden for 30 sekunder i
  100 % af testene. *Kilde: INT, PF.*
- **SC-004**: Produktionslisten for en dag stemmer i 100 % af testene med summen af de betalte
  bestillinger til den dag. *Kilde: INT (planlægning).*
- **SC-005**: Opslag af bestillinger og betalingsstatus svarer på under 2 sekunder for 95 % af
  kaldene i en belastningstest med mindst 22 bestillinger pr. minut (2 × den højeste frokosttravlhed
  i kassedataene). *Kilde: KD, C4.*
- **SC-006**: 100 % af appens takeaway-bestillinger har HUB, salgssted, gæstetype,
  betalingsmetode, betalingskanal, beløb, bestillings- og afhentningstidspunkt, status, Kilde og
  Testbetaling. *Kilde: C5.*
- **SC-007**: De importerede takeaway-data for september 2026 stemmer med kassedataene: 1.128 stk.
  og 45.100 kr. inkl. moms. Frokosttallet fra fase 1 (25.458 frokoster, 001 SC-008) er uændret.
  *Kilde: KD-TA, C6.*
- **SC-008**: En pris, gæstetype, et beløb, et passeret tidspunkt eller en udsolgt ret sendt fra
  klienten giver i 100 % af testene en afvist bestilling og ingen betaling. *Kilde: C5, C7.*
- **SC-009**: Et afhentningstidspunkt kl. 16.00 dansk tid gemmes som 14.00 UTC den 23/10-2026 og
  som 15.00 UTC den 26/10-2026 og vises som 16.00 begge gange. *Kilde: KD, C5.*
- **SC-010**: Personalet har ingen andre nye handlinger end "Klar", "Udleveret", "Fortryd" og
  "Udsolgt", og
  ingen bestilling skal tastes ind manuelt. *Kilde: PF ("uden ekstra personale").*

---

## Assumptions

- Takeaway er aftensmad, der hentes samme dag efter frokost. Gruppen ved ikke sikkert, om
  takeaway i dag kun udleveres i én HUB (HUB2 Kantinen, hvor det bogføres) eller fra en kantine i
  hver HUB (varetitlerne nævner HUB1–3). Derfor er det stamdata, som admin bestemmer (FR-025).
  Testdata slår takeaway til for kantinen i hver HUB (HUB1 Kantinen, HUB2 Kantinen og HUB3's
  kantine). Det skal afklares med Madkastellet.
- Takeaway er åbent på hverdage. Helligdage og lukkedage håndteres ved at fjerne dagen i
  afhentningsopsætningen.
- Der er ingen kapacitetsgrænse pr. afhentningstidspunkt. Ca. 51 retter pr. dag fordelt på tre
  HUB'er (KD-TA) giver ikke behov for det. Personalet bruger "Udsolgt", når en ret slipper op.
- En bestilling kan højst indeholde 20 stk. Kassedataene viser ca. 2,2 stk. pr. bestilling, så
  grænsen rammer kun fejltastninger. Større bestillinger hører under mødeforplejning (fase 3).
- Ordrenummeret er "T-" og et fortløbende nummer pr. salgssted og afhentningsdag, fx "T-042".
- Personalet ser alle HUB'er og vælger selv HUB og dag i oversigten. Der er ingen kobling mellem en
  personalekonto og et bestemt salgssted i fase 2.
- Kassedataene viser 4 kager i september, heraf én solgt til 20 kr. Den betragtes som en
  undtagelse. Prisen gemmes alligevel pr. produkt og gæstetype, så Madkastellet kan ændre den.
- Takeaway-arkene ligger kun i `HUB2 Kantinen`-filerne. Om takeaway også står i arket *PLU rapport
  Total*, som fase 1 importerer, tjekkes i planen, så salget ikke tælles to gange (FR-031).
- Personalet udleverer som i dag. Hvordan bestillinger findes og udleveres i dag, er ikke kortlagt
  i BPMN as-is, som kun dækker frokostbetalingen.
- Testdata ved opstart omfatter takeaway-retterne fra kassedataene med priser,
  afhentningsopsætning for HUB1–3 og en personalekonto (C10).

## Uden for omfanget

- Saldo, wallet og købekort (gruppens beslutning 2/12).
- Annullering, ændring og refusion af en betalt bestilling i appen. Kilderne kræver det ikke, og
  gæsten kontakter kantinen. En afventende betaling kan stadig annulleres som i fase 1.
- QR-scanning ved afhentning (constitution, "Afgrænsning": senere udvidelse).
- Kapacitetsstyring pr. afhentningstidspunkt, lagerstyring og allergenmærkning ud over
  beskrivelsen af retten.
- Push-notifikationer, mail eller SMS, når bestillingen er klar. Status ses i appen.
- Mødeforplejning og lokalebooking (fase 3, kun arkitektur).
- Rapporter og dashboards i appen (kun Tableau).
- Live-integration med kassesystemet og med den nuværende webshop og QuickPay.
- Rigtige betalinger (kun Nets' testmiljø og simulering).

---

## Clarifications

### Session 2026-12-09

Gruppen valgte det anbefalede svar på alle tre spørgsmål fra `/speckit-specify`.

- Q: Hvilke afhentningstider skal gæsten kunne vælge imellem? → A: Intervaller på 15 minutter i
  et tidsrum, som admin sætter pr. salgssted. Testdata: kl. 15.00–17.00 (FR-005).
- Q: Hvornår er bestillingsfristen, og hvor mange dage frem kan gæsten bestille? → A: Kl. 14.00
  dansk tid samme dag og 5 åbningsdage frem. Admin kan ændre begge (FR-006, FR-026).
- Q: Skal interne gæster betale en anden takeaway-pris end eksterne? → A: Nej. Alle betaler 40 kr.
  pr. stk. som i `Prisoversigt.xlsx`, men prisen gemmes pr. gæstetype (FR-009).

`/speckit-clarify`:

- Q: Hvilket af HUB1's salgssteder skal udlevere takeaway? → A: Det skal kunne ændres på
  administrationssiden. Gruppen ved ikke, om takeaway kun udleveres i én HUB eller fra en kantine
  i hver HUB. Admin slår takeaway til og fra pr. salgssted (ingen, ét eller flere pr. HUB).
  Testdata: kantinen i hver HUB (FR-005, FR-025, Assumptions).
- Q: Hvilke statusser skal personalet kunne sætte, og skal de kunne fortryde en markering? → A:
  Kun "Klar til afhentning" (valgfri) og "Udleveret". Den seneste markering kan fortrydes samme
  dag. "Ikke afhentet" sætter systemet selv (FR-022, FR-023, US3).
- Q: Hvornår får en betalt bestilling, der ikke er udleveret, status "Ikke afhentet", og kan
  personalet stadig udlevere den samme dag? → A: Ved midnat dansk tid. Til og med 23.59.59 kan
  personalet udlevere den, også efter afhentningstidsrummet (FR-023, US3, Edge Cases).

---

## Sporbarhed (oversigt)

| Problem fra analysen | Kilde | Løses af |
| --- | --- | --- |
| Værdien ligger i bestilling og planlægning | INT, C1 | US1, US2, FR-005, FR-006, FR-019–FR-021 |
| Køkkenet skal kende antallet pr. ret i forvejen | INT, KD-TA | US2, FR-020, SC-004 |
| Takeaway er forudbetalt og skal blive ved med at være det | INT, KD-TA | FR-002, FR-011–FR-015, FR-018 |
| Det skal være nemt for gæsten | PF | FR-001, FR-008, SC-001 |
| Ingen ekstra personale | PF | FR-018, FR-021, FR-022, SC-010 |
| Takeaway bogføres i HUB2 som mødemad; HUB kan ikke ses | KD-TA, GAP G6 | US5, FR-028, FR-031 |
| Ingen data om, hvad der ikke bliver hentet | GAP G4 | US3, FR-023, FR-030 |
| Køb skal kunne fordeles på medarbejdere og gæster | PF | FR-009, FR-028 |
| Takeaway må ikke få sin egen betalingsløsning | AFG, C8 | FR-001, FR-002, FR-034 |
