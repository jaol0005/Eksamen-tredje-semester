# Feature Specification: Fase 2 – Takeaway med forudbetaling og afhentningstidspunkt

**Feature Branch**: `002-takeaway`
**Created**: 2026-12-07
**Updated**: 2026-12-08 (afstemt med Constitution 2.1.0, lokalt godkendt som arbejdsgrundlag)
**Status**: Draft
**Constitution**: 2.1.0 (lokalt godkendt som arbejdsgrundlag for den selvstændige implementering på `jazmin-implementation`; ikke en gruppe-godkendelse. Gruppens senest vedtagne version er 1.0.0.)
**Input**: Oprindelig featurebeskrivelse ajourført 2026-12-08: Gæsten bestiller og betaler
takeaway, vælger afhentningstidspunkt, og køkkenet får en oversigt over betalte bestillinger.
Takeaway genbruger fase 1's profil, sikre login og betalingsintegration: Nets/Nexi testkort samt
FakePaymentGateway til test og offline demo med tydelig adskillelse. Takeaway virker via web/PWA
og genbruger multiplatformarkitekturen for native iOS og Android. Ordrebekræftelse vises først
efter backendverificering, og gæsten vender sikkert tilbage efter betaling. Der er ingen saldo
eller wallet. Apple Pay og MobilePay kan tilføjes, når udbyder og aftaler tillader det. Værdien
ligger i bestilling og planlægning, ikke i betalingskontrol.

---

## Kildenøgle (constitution princip 1)

Hvert krav i denne spec har en henvisning til den kilde, det løser et problem fra. Krav, der kun
følger af en regel i constitution, henviser til princippet (fx **C2**), men skal stadig løse et
dokumenteret problem.

| Nøgle | Kilde |
|---|---|
| **PF** | Problemformuleringen (constitution, afsnittet "Problemformulering") |
| **INT** | Interview med Martine og Katrine, HUB1, 26/11-2026. Om takeaway: den er svær at snyde med, fordi den er forudbetalt; værdien ligger i bestilling og planlægning (constitution princip 1) |
| **KD-TA** | Takeaway i Madkastellets kassedata sep–okt 2026 (`HUB2 Kantinen`-filerne, arkene *PLU rapport Take Away Specialities*, *Take Away Varegruppe rapport* og *Finans rapport*). Se faktaboksen nedenfor |
| **KD-PRIS** | `Prisoversigt.xlsx`: "Take away" 40 kr. pr. stk. inkl. moms |
| **GAP G4, G6** | Gap-analyse: G4 ingen data om bortfald, G6 ingen samlet styring på tværs af HUB'er |
| **AFG** | Constitution, afsnittet "Afgrænsning", fase 2 |
| **001** | Spec for fase 1 (`.specify/memory/spec.md`); profil, gæstetype og betaling genbruges herfra |
| **C1–C13** | Principperne i Constitution 2.1.0, lokalt godkendt for den selvstændige implementering |

> **Faktaboks KD-TA (kassedata, Madkastellets egne tal):**
>
> - Takeaway er aftensmad: *Dagens varme ret* og *Dagens vegetarret* for hver HUB, tre
>   specialiteter (*Globetrotter*, *Sprout*, *Homebound*) og *Dagens kage*.
> - Den sælges i dag online og betales forud via QuickPay (betalingsformerne `QP_dankort`,
>   `QP_visa`, `QP_mastercard` og `QP_mastercard-debet`).
> - September 2026: 1.128 stk. (heraf 4 kager) for 45.100 kr. fordelt på 514 onlinebetalinger, dvs. ca.
>   2,2 stk. pr. bestilling og ca. 51 stk. pr. frokostdag (22 dage).
> - Oktober 2026: 1.000 stk. for 40.000 kr. fordelt på 454 onlinebetalinger.
> - Alt takeaway bogføres i HUB2 Kantinens kasse under varegruppen *Møde og Konference Mad*,
>   også retter til HUB1 og HUB3. Afhentnings-HUB'en kan kun ses i varetitlen, og
>   specialiteterne har ingen HUB.

Tal fra interviewet er **Madkastellets estimater** (C5).

---

## User Scenarios & Testing *(mandatory)*

> MVP for fase 2 er User Story 1 + 2 tilsammen: en gæst kan bestille og betale takeaway til et
> afhentningstidspunkt, og køkkenet kan se de betalte bestillinger. Hver historie kan stadig
> testes for sig.

### User Story 1 – Gæsten bestiller og betaler takeaway til et afhentningstidspunkt (Priority: P1)

En gæst åbner appen på web/PWA eller en forberedt native platform, vælger HUB, antal portioner af dagens ret, afhentningsdag og -tidspunkt og betaler med testkort gennem
Nets/Nexi testmiljø. Når backenden har verificeret betalingen, vender gæsten sikkert tilbage til
appen, som viser en digital ordrebekræftelse med ordrenummer, retter, afhentningssted og
afhentningstidspunkt. FakePaymentGateway bruges til tests og offline demo og vises særskilt som
simuleret betaling. Betalingen og login genbruges fra frokost; der er ingen saldo.

**Kilder:** INT (værdien ligger i bestilling og planlægning; takeaway er forudbetalt), KD-TA
(onlinebestilling med forudbetaling, ca. 2,2 retter pr. bestilling), PF ("nemt for gæsterne at
betale"), AFG, C2, C4, C7, C8, C12.

**Why this priority**: Uden bestilling og betaling er der ingen takeaway. At gæsten vælger et
afhentningstidspunkt på forhånd, er det, der gør det muligt for køkkenet at planlægge.

**Independent Test**: Log ind som testgæst, bestil to portioner af dagens ret til et
afhentningstidspunkt senere i dag, gennemfør Nets/Nexi testkortbetaling og kontrollér sikker
tilbagevenden samt ordrebekræftelsen efter backendverificering. Afvis og annullér en betaling,
afprøv afventende status og FakePaymentGateway offline; kontrollér at der ikke vises en
uretmæssig bekræftelse eller oprettes en betalt bestilling.

**Acceptance Scenarios**:

1. **Given** en logget ind gæst med standard-HUB, **When** gæsten vælger antal portioner, et ledigt
   afhentningstidspunkt og gennemfører betalingen, og Nets bekræfter den over for backenden,
   **Then** viser appen en ordrebekræftelse med teksten "Testbetaling", ordrenummer, retter og
   antal, beløb, afhentningssted og afhentningstidspunkt i dansk tid.
2. **Given** en gæst er i gang med at betale, **When** betalingen afvises eller annulleres,
   **Then** vises ingen ordrebekræftelse, bestillingen sendes ikke til køkkenet, og gæsten får en
   besked om, hvad der gik galt, og hvad gæsten kan gøre nu.
3. **Given** klienten melder "betaling gennemført", men Nets har ikke bekræftet betalingen,
   **When** gæsten venter, **Then** viser appen, at betalingen afventer bekræftelse, og
   bestillingen vises ikke for køkkenet.
4. **Given** Nets sender den samme bekræftelse flere gange, **When** backenden modtager dem,
   **Then** findes der præcis én betalingsbekræftelse og én takeaway-bestilling.
5. **Given** bestillingsfristen for den valgte dag er overskredet, eller tidspunktet er passeret,
   **When** gæsten forsøger at vælge det, **Then** kan tidspunktet ikke vælges, og appen viser
   de tidspunkter, der stadig kan vælges.
6. **Given** en gæst har bestilt, **When** gæsten åbner appen igen senere, **Then** kan gæsten
   se sine kommende og tidligere bestillinger med status og vise ordrebekræftelsen igen.
7. **Given** gæsten gennemfører betaling på web/PWA, iOS eller Android, **When**
   betalingsudbyderen sender gæsten tilbage, **Then** vender gæsten tilbage til den påbegyndte
   appoplevelse, og ordrebekræftelsen vises kun efter backendens verificering.
8. **Given** Nets/Nexi afviser eller annullerer betalingen, eller status stadig afventer, **When**
   gæsten vender tilbage, **Then** oprettes ingen betalt bestilling, og køkkenet ser den ikke.
9. **Given** FakePaymentGateway anvendes til test eller offline demo, **When** den simulerede
   betaling gennemføres, **Then** vises den som "Simuleret betaling" og ikke som "Testbetaling".
10. **Given** gæsten logger ud eller sessionen udløber på web/PWA, iOS eller Android, **When**
    gæsten forsøger at åbne sine bestillinger, **Then** kræves gyldig autentificering, og
    bestillings- og betalingsoplysninger vises ikke før login.

---

### User Story 2 – Køkkenet ser betalte bestillinger og kan planlægge (Priority: P1)

Køkkenpersonalet åbner takeaway-oversigten for deres HUB og dag. Oversigten viser kun betalte
bestillinger, sorteret efter afhentningstidspunkt, og et samlet antal pr. ret, så køkkenet ved,
hvor meget der skal laves. Nye betalte bestillinger dukker op uden, at nogen skal taste dem ind.

**Kilder:** INT (værdien ligger i planlægning), KD-TA (ca. 51 retter pr. dag fordelt på 3 HUB'er
og 10 varer), PF ("uden ekstra personale"), AFG ("køkkenet får en oversigt over betalte
bestillinger"), C2, C7.

**Why this priority**: Oversigten er det, køkkenet får ud af takeaway-modulet. Uden den skal
nogen stadig samle bestillingerne manuelt.

**Independent Test**: Opret tre bestillinger til to forskellige tidspunkter (to betalte og én
afvist), log ind som personale og se, at kun de to betalte vises med korrekt sum pr. ret.

**Acceptance Scenarios**:

1. **Given** betalte bestillinger til i dag i HUB2, **When** personalet åbner oversigten for
   HUB2 og i dag, **Then** vises hver bestilling med ordrenummer, gæstens navn, retter og antal,
   afhentningstidspunkt og status, sorteret efter afhentningstidspunkt.
2. **Given** den samme oversigt, **When** personalet ser på produktionslisten, **Then** vises det
   samlede antal af hver ret for dagen og for hvert afhentningstidspunkt.
3. **Given** en afventende, afvist eller annulleret betaling, **When** personalet åbner
   oversigten, **Then** vises bestillingen ikke.
4. **Given** en gæst betaler en ny bestilling til i dag, **When** personalet har oversigten
   åben, **Then** vises bestillingen inden for 30 sekunder uden manuel genindlæsning.
5. **Given** en gæst eller en bruger uden login, **When** de forsøger at åbne oversigten,
   **Then** afvises forsøget (forkert rolle eller manglende login).
6. **Given** personalet vælger en kommende dag, **When** oversigten åbnes, **Then** vises de
   betalte bestillinger til den dag, så køkkenet kan planlægge indkøb og produktion.
7. **Given** personale bruger en tablet i køkkenet, **When** de åbner, filtrerer og opdaterer
   oversigten, **Then** kan de se de samme bestillinger og produktionssummer som på computer.

---

### User Story 3 – Personalet markerer bestillinger som klar og udleveret (Priority: P2)

Når en bestilling er pakket, markerer personalet den som klar. Når gæsten henter den og viser
sin ordrebekræftelse med ordrenummer, markerer personalet den som udleveret med ét tryk. Gæsten
kan se status i appen.

**Kilder:** C7 (personale kan se og opdatere takeaway-bestillinger), GAP G4 (ingen data om
bortfald), INT (planlægning), C4.

**Why this priority**: Status gør det muligt at finde den rigtige pose ved afhentning og at se,
hvor mange bestillinger der ikke bliver hentet. Takeaway kan bruges uden den, fordi
betalingen allerede er sikret.

**Independent Test**: Markér en betalt bestilling som klar og derefter som udleveret, og se, at
status skifter både i oversigten og hos gæsten; forsøg at markere en udleveret bestilling som
udleveret igen.

**Acceptance Scenarios**:

1. **Given** en betalt bestilling, **When** personalet markerer den som klar, **Then** skifter
   status til "Klar til afhentning" i oversigten og hos gæsten.
2. **Given** en bestilling, der er klar, **When** personalet finder den ud fra ordrenummeret på
   gæstens ordrebekræftelse og markerer den som udleveret, **Then** skifter status til
   "Udleveret" med tidspunkt.
3. **Given** en bestilling, der allerede er udleveret, **When** personalet forsøger at markere
   den som udleveret igen, **Then** afvises det med beskeden "Allerede udleveret".
4. **Given** to personaler markerer den samme bestilling på samme tid, **When** serveren
   behandler begge, **Then** registreres højst én udlevering.
5. **Given** en betalt bestilling, der ikke er hentet ved dagens lukketid for afhentning, **When**
   dagen er slut, **Then** får den status "Ikke afhentet" og kan skelnes fra udleverede
   bestillinger i datagrundlaget.

---

### User Story 4 – Admin vedligeholder takeaway-menu, priser og afhentningstider (Priority: P3)

Admin vedligeholder takeaway-retterne, deres priser pr. gæstetype, hvilke HUB'er og
salgssteder der udleverer takeaway, afhentningstiderne og bestillingsfristen. Det sker i den
samme stamdata-administration som i fase 1.

**Kilder:** KD-TA (retter pr. HUB og specialiteter), KD-PRIS, GAP G6, AFG (admin kun til
stamdata), C7.

**Why this priority**: Systemet kan køre på testdata fra opstarten (C10), men Madkastellet skal
selv kunne skifte retter, priser og tider uden en udvikler.

**Independent Test**: Log ind som admin, deaktivér en ret og ændr afhentningstiderne for HUB3,
og se, at næste bestilling bruger de nye stamdata, mens tidligere bestillinger er uændrede.

**Acceptance Scenarios**:

1. **Given** en admin, **When** admin opretter, ændrer eller deaktiverer en takeaway-ret eller
   dens pris pr. gæstetype, **Then** bruges ændringen ved næste bestilling, og tidligere
   bestillinger beholder deres retter og beløb.
2. **Given** en admin, **When** admin ændrer afhentningstider eller bestillingsfrist for et
   salgssted, **Then** kan gæsten kun vælge de nye tider ved næste bestilling, og allerede
   betalte bestillinger beholder deres tidspunkt.
3. **Given** en gæst eller personale, **When** de forsøger at ændre takeaway-stamdata, **Then**
   afvises forsøget (forkert rolle).

---

### User Story 5 – Takeaway indgår i datagrundlaget til Tableau (Priority: P3)

Alle takeaway-bestillinger fra appen registreres med HUB, salgssted, gæstetype,
betalingsmetode, beløb, bestillingstidspunkt, afhentningstidspunkt og status. De historiske
takeaway-salg fra kassedata kan skelnes fra frokost og fra mødemad.

**Kilder:** PF ("datagrundlag, der viser køb fordelt på medarbejdere og gæster"), KD-TA
(takeaway bogføres i HUB2 under *Møde og Konference Mad*), GAP G4, G6, C5, C6.

**Why this priority**: I dag kan ledelsen ikke se, hvilken HUB takeaway hentes i, eller hvor
meget af det der hentes af medarbejdere og gæster. Det kræver, at User Story 1 registrerer
data.

**Independent Test**: Gennemfør et par testbestillinger i forskellige HUB'er, importér
kassedataene for september og åbn udtrækket: appens takeaway har HUB og gæstetype, og de
historiske takeaway-salg står som takeaway og ikke som mødemad.

**Acceptance Scenarios**:

1. **Given** en betalt takeaway-bestilling, **When** den registreres, **Then** har den HUB,
   salgssted, gæstetype, betalingsmetode, beløb, bestillingstidspunkt, afhentningstidspunkt,
   status, kilde (App) og Testbetaling (Ja); hver ret er en linje med antal og beløb.
2. **Given** kassedataenes takeaway-linjer, **When** de importeres, **Then** er de markeret som
   takeaway, afhentnings-HUB'en er udledt af varetitlen, hvor den står, og ellers "Ukendt".
3. **Given** de importerede septemberdata, **When** takeaway summeres, **Then** viser de
   1.128 stk. og 45.100 kr. inkl. moms.
4. **Given** Tableau, **When** Tableau henter takeaway-data, **Then** kan Tableau kun læse.

---

### Edge Cases

- **Gentagen bekræftelse fra Nets**: giver én betalingsbekræftelse og højst én
  takeaway-bestilling (C2).
- **Nets svarer ikke**: bestillingen står som afventende, vises ikke for køkkenet, og gæsten
  trækkes ikke to gange, hvis gæsten prøver igen (C2, C10).
- **Gæsten vender tilbage efter betaling, men Nets/Nexi-status mangler eller er ugyldig**:
  ordrebekræftelse vises ikke, og bestillingen forbliver afventende, indtil backendens
  verificering er gennemført (C2, C12).
- **Nets/Nexi afviser eller annullerer betalingen**: gæsten kan vende tilbage til appen, men der
  oprettes ingen betalt bestilling, og køkkenet ser den ikke (C2, C12).
- **FakePaymentGateway bruges i offline demo**: betalingen vises som simuleret og kan ikke
  forveksles med en Nets-testkortbetaling (C2, C7, C11).
- **Gæsten vender tilbage efter logout eller udløbet session**: gæsten skal autentificeres igen
  før beskyttede oplysninger eller funktioner kan åbnes; retur fra betaling giver ikke adgang i
  sig selv (C7, C12).
- **Bestillingsfristen passerer, mens gæsten betaler**: tidspunktet holdes for den bestilling,
  der er startet, hvis betalingen bekræftes inden for betalingens tidsgrænse. Ellers afvises
  bestillingen, og en eventuel betaling annulleres (C2).
- **En ret deaktiveres, mens den ligger i kurven**: serveren afviser bestillingen før betaling og
  beder gæsten fjerne retten.
- **Prisen ændres, mens gæsten bestiller**: serveren beregner prisen, når bestillingen oprettes
  før betaling; beløbet ændres ikke bagefter (C5).
- **Klienten sender en anden pris, gæstetype eller HUB end tilladt**: værdierne ignoreres eller
  afvises; prisen følger den bekræftede gæstetype (C5, C7).
- **Fejl midt i bekræftelsen**: hele ændringen af betaling og bestilling rulles tilbage (C9).
- **Skift mellem sommer- og vintertid (25. oktober 2026)**: et afhentningstidspunkt kl. 16.00
  dansk tid vises som kl. 16.00 før og efter skiftet (C5).
- **Bestilling til en dag, hvor salgsstedet er lukket**: dagen kan ikke vælges.
- **Gæsten vil annullere eller ændre en betalt bestilling**: kan ikke ske i appen i fase 2;
  gæsten kontakter kantinen (se Ude af scope).
- **Gæst uden smartphone**: bestiller takeaway som i dag uden appen; fase 2 tilføjer ingen ny opgave for personalet for disse gæster.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Profil, gæstetype og betaling (genbruges fra fase 1)

- **FR-001**: Takeaway SKAL bruge den samme profil, standard-HUB og gæstetype som frokost
  (001 FR-001–FR-004). Gæsten skal ikke oprette en ny profil. *Kilde: AFG, C8.*
- **FR-002**: Takeaway SKAL genbruge fase 1's betalingsintegration, login og
  multiplatformarkitektur og sikker håndtering af gatewayoplysninger. Den reelle betaling SKAL
  bruge Nets/Nexi testmiljø med testkort;
  FakePaymentGateway SKAL kunne bruges til automatiske tests og offline demo og SKAL mærkes som
  simuleret. Apple Pay og MobilePay kan tilføjes, når de er understøttet og aktiveret af
  udbyderen, og virksomhedens aftaler tillader det. Takeaway MÅ IKKE have sin egen
  betalingsløsning, saldo eller wallet. *Kilde: AFG, KD-TA (forudbetaling online i dag), C2, C7,
  C8, C12.*

#### Menu og bestilling

- **FR-003**: Gæsten SKAL kunne se takeaway-menuen for sin standard-HUB eller en anden valgt
  HUB med navn, beskrivelse og pris for gæstens bekræftede gæstetype. *Kilde: KD-TA (retter pr.
  HUB og specialiteter), KD-PRIS, C5.*
- **FR-004**: Gæsten SKAL kunne bestille én eller flere portioner af dagens ret i den valgte HUB. *Kilde: Madkastellet 10/12-2026.*
- **FR-005**: Gæsten SKAL vælge afhentningssted, afhentningsdag og afhentningstidspunkt ud fra
  de tider, admin har sat for salgsstedet. Gæsten SKAL kunne bestille til i dag og til senere
  åbningsdage inden for den bestillingshorisont, admin har sat. *Kilde: INT (værdien ligger i
  bestilling og planlægning), AFG ("vælger et afhentningstidspunkt").*
- **FR-006**: Tidspunkter, der er passeret, eller hvor bestillingsfristen er overskredet, MÅ
  IKKE kunne vælges, og serveren SKAL afvise dem, også hvis klienten sender dem. *Kilde: INT
  (planlægning), C7 (input valideres på serveren).*
- **FR-007**: En bekræftet takeaway-bestilling SKAL kunne nås på **højst 4 trin** fra åbning af
  appen for en logget ind gæst med standard-HUB og et gemt eller forudfyldt betalingsmiddel:
  (1) vælg HUB og antal portioner af dagens ret, (2) vælg afhentningsdag og -tidspunkt, (3) vælg betalingsmetode og
  tryk "Betal", (4) godkend i Nets/Nexi testkortvinduet eller en anden aktiveret
  betalingsmetodes godkendelsesforløb. Ordrebekræftelsen vises derefter automatisk efter
  backendverificering. Første gang kortdata skal tastes ind, tæller indtastningen i Nets'
  formular som en del af trin 4. Afhentningstidspunktet BØR være forudvalgt til det første
  ledige tidspunkt, så trin 2 kan springes over. *Kilde: PF ("nemt for gæsterne"), C4.*

#### Pris og betaling

- **FR-008**: Serveren SKAL beregne prisen for hver ret og den samlede pris ud fra den
  bekræftede gæstetype og de gældende priser, når bestillingen oprettes. Pris, gæstetype og
  beløb fra klienten MÅ IKKE påvirke beløbet. *Kilde: KD-PRIS, C5, C7.*
- **FR-009**: Systemet SKAL kun registrere en takeaway-bestilling som betalt, når backenden har
  verificeret betalingen hos den valgte gateway og knyttet bekræftelsen til den rigtige
  transaktion. En Nets/Nexi testbetaling SKAL verificeres hos Nets/Nexi; en klientbesked er ikke
  nok. *Kilde: C2.*
- **FR-010**: En afvist, afventende eller annulleret betaling MÅ IKKE give en ordrebekræftelse
  og MÅ IKKE sendes til køkkenet som betalt. *Kilde: C2.*
- **FR-011**: Gentagne og samtidige bekræftelser af den samme betaling SKAL give én gemt
  betalingsbekræftelse og højst én takeaway-bestilling. *Kilde: C2, C11.*
- **FR-012**: Betaling og bestilling SKAL opdateres i én databasetransaktion, så der aldrig
  findes en betalt bestilling uden en bekræftet betaling eller omvendt. *Kilde: C9.*
- **FR-013**: Nets/Nexi-testkortbetalinger SKAL vises som "Testbetaling"; FakePaymentGateway-
  betalinger SKAL vises som "Simuleret betaling" og MÅ IKKE forveksles med Nets-betalinger.
  Betaling med rigtige penge MÅ IKKE forekomme. Systemet MÅ IKKE håndtere kortdata. *Kilde:
  C7, C11.*

#### Ordrebekræftelse og gæstens oversigt

- **FR-014**: Efter bekræftet betaling SKAL appen vise en digital ordrebekræftelse med korrekt
  betalingstype ("Testbetaling" eller "Simuleret betaling"), ordrenummer, retter og antal, beløb, afhentningssted og
  afhentningstidspunkt. Ordrenummeret SKAL være kort nok til at blive sagt eller læst højt ved
  afhentning. *Kilde: AFG, C3 (digital betalingsbekræftelse), C4.*
- **FR-015**: Gæsten SKAL kunne se sine kommende og tidligere takeaway-bestillinger med status
  (Afventer betaling, Betalt, Klar til afhentning, Udleveret, Ikke afhentet, Ikke gennemført) og
  åbne ordrebekræftelsen igen. "Ikke gennemført" bruges, når betalingen er afvist, annulleret
  eller ikke blev bekræftet i tide, og den viser ingen ordrebekræftelse. *Kilde: INT
  (planlægning), C2, C4.*
- **FR-016**: Afhentning MÅ IKKE kræve scanning. Personalet finder bestillingen ud fra
  ordrenummer eller navn. *Kilde: C3 (ingen scanning), AFG (QR-scanning er en senere
  udvidelse), INT (takeaway er svær at snyde med, fordi den er forudbetalt).*

#### Køkkenets oversigt

- **FR-017**: Personale SKAL kunne åbne en oversigt over betalte takeaway-bestillinger for et
  valgt salgssted og en valgt dag, sorteret efter afhentningstidspunkt, med ordrenummer,
  gæstens navn, retter og antal og status. Oversigten MÅ IKKE vise ubetalte bestillinger.
  *Kilde: AFG, INT (planlægning), C2, C7.*
- **FR-018**: Oversigten SKAL vise det samlede antal af hver ret for dagen og for hvert
  afhentningstidspunkt (produktionsliste). *Kilde: INT (værdien ligger i planlægning), KD-TA
  (10 varer fordelt på 3 HUB'er).*
- **FR-019**: En ny betalt bestilling til den viste dag SKAL dukke op i en åben oversigt inden
  for 30 sekunder uden manuel genindlæsning og uden, at nogen skal taste den ind. *Kilde: PF
  ("uden ekstra personale"), INT.*
- **FR-020**: Personale SKAL kunne markere en betalt bestilling som "Klar til afhentning" og
  som "Udleveret" med ét tryk hver. En bestilling SKAL højst kunne udleveres én gang, også ved
  samtidige markeringer. *Kilde: C7, GAP G4.*
- **FR-021**: En betalt bestilling, der ikke er udleveret, når dagens afhentningstid er slut,
  SKAL få status "Ikke afhentet" og bortfalde uden refusion, som en ikke hentet frokost i fase 1
  (001 FR-016). Den SKAL kunne skelnes fra udleverede bestillinger i datagrundlaget. *Kilde:
  GAP G4, 001 (Clarifications 2026-12-04), C6.*
- **FR-022**: Personale SKAL kun se bestillinger til de salgssteder, deres konto hører til.
  *Kilde: C7, GAP G6.*

#### Administration (kun stamdata)

- **FR-023**: Admin SKAL kunne vedligeholde dagens ret pr. HUB og dag samt takeaway-priser pr. gæstetype. Ændringer MÅ IKKE ændre indhold eller beløb på betalte bestillinger. *Kilde: Madkastellet 10/12-2026, C7.*
- **FR-024**: Admin SKAL for hvert takeaway-salgssted kunne angive afhentningsdage,
  afhentningstidsrum, længden af et afhentningsinterval, bestillingsfrist og
  bestillingshorisont. *Kilde: INT (planlægning), AFG.*
- **FR-025**: Appen MÅ IKKE indeholde rapporter eller dashboards for takeaway; rapportering sker
  kun i Tableau. *Kilde: AFG.*

#### Data, udtræk og import

- **FR-026**: Systemet SKAL registrere hver takeaway-bestilling med HUB, salgssted, gæstetype,
  betalingsmetode, gateway-/betalingsmiljø, beløb, bestillingstidspunkt, afhentningstidspunkt,
  status, kilde og Testbetaling, og hver ret som en linje med antal og beløb i øre. Nets/Nexi-
  testbetaling og simuleret betaling SKAL kunne skelnes. Manglende oplysninger registreres som
  "Ukendt". *Kilde: PF, KD-TA, GAP G6, C5, C9.*
- **FR-027**: Tidspunkter SKAL gemmes i UTC og vises i dansk tid. *Kilde: KD (tidsskifte
  25/10-2026), C5.*
- **FR-028**: Takeaway-data SKAL kunne trækkes ud til Tableau uden manuel bearbejdning med kun
  læseadgang, i samme udtræk som frokostdata, og takeaway SKAL kunne skelnes fra frokost.
  *Kilde: PF, C5, C6.*
- **FR-029**: Ved import af de historiske kassedata (001 FR-026) SKAL takeaway-linjer markeres
  som takeaway, også selv om kassen har dem under *Møde og Konference Mad*. Afhentnings-HUB'en
  SKAL udledes af varetitlen, hvor den står (fx "Dagens varme ret HUB1"), og ellers registreres
  som "Ukendt". Gæstetype registreres som "Ukendt". *Kilde: KD-TA, GAP G6, C5.*

#### Generelt

- **FR-030**: Adgangen SKAL styres med rollerne Gæst (bestille og betale), Personale (se og
  opdatere takeaway-bestillinger) og Admin (stamdata). Manglende login afvises som
  uautoriseret, forkert rolle som forbudt. *Kilde: C7.*
- **FR-031**: Brugerfladen SKAL være på dansk og fungere på mobil, tablet og computer.
  Køkkenets oversigt SKAL kunne bruges på en tablet i køkkenet, herunder filtrering og ændring af
  bestillingsstatus. Fejlbeskeder SKAL sige, hvad der gik galt, og hvad brugeren skal gøre nu.
  *Kilde: C4.*
- **FR-032**: Takeaway SKAL være et selvstændigt modul, der bygger på de samme brugere, HUB'er,
  salgssteder, produkter, priser og betalinger som frokost, med egne endpoints til bestillinger
  dokumenteret i OpenAPI, og SKAL genbruge fase 1's platformgrænser og miljøkonfiguration.
  *Kilde: C8, C12.*
- **FR-033**: Gæsten SKAL kunne bestille og betale takeaway gennem webversionen som PWA, der kan
  startes med Docker Compose. Fase 2 SKAL være forberedt til native iOS- og Android-builds;
  offentliggørelse i appbutikker er ikke påkrævet. *Kilde: C10, C12.*
- **FR-034**: Takeaway SKAL genbruge fase 1's login og autentificering på web/PWA og de
  native-forberedte platforme. Beskyttede funktioner SKAL kræve gyldig session; logout eller
  udløbet session MÅ IKKE give adgang, og loginoplysninger eller tokens MÅ IKKE eksponeres i
  brugerflade, betalingsreturadresse eller logs. *Kilde: C7, C12.*
- **FR-035**: Efter betaling SKAL gæsten kunne vende sikkert tilbage til den platform, hvor
  takeaway-bestillingen blev startet. Retur fra Nets/Nexi MÅ IKKE i sig selv oprette en
  ordrebekræftelse eller vise bestillingen som betalt; det kræver backendens verificering. Kravet
  gælder web/PWA og native iOS- og Android-forløb. *Kilde: C2, C12.*
- **FR-036**: Takeaway SKAL anvende samme miljø- og gatewayklassifikation som fase 1, så
  Nets/Nexi-testbetaling og FakePaymentGateway-simulation kan skelnes i brugerflade og
  registreringer. Konkrete platform- og API-konfigurationsvalg fastlægges i Plan. *Kilde: C7,
  C8, C12.*

### Key Entities *(include if feature involves data)*

Genbruges fra fase 1: **Bruger**, **Lejer**, **HUB**, **Salgssted**, **Produkt**, **Pris** og
**Betaling**.

- **Dagens takeaway-menu**: én dagens ret pr. HUB og dag; navn og pris kopieres til bestillingen.
- **Pris**: beløb i øre pr. produkt og gæstetype med gyldighedsperiode (som i fase 1).
- **Afhentningsopsætning**: pr. salgssted; afhentningsdage, tidsrum, intervallængde,
  bestillingsfrist og bestillingshorisont.
- **Takeaway-bestilling**: én gæsts bestilling til ét salgssted og ét afhentningstidspunkt;
  ordrenummer, gæstetype, samlet beløb, status (afventer betaling, betalt, klar, udleveret,
  ikke afhentet, afvist/annulleret), bestillingstidspunkt, udleveringstidspunkt og reference
  til præcis én betaling. Kilde = App, Testbetaling = Ja.
- **Bestillingslinje**: produkt, antal og beløb i øre, fastlåst ved bestillingen.
- **Betaling**: som i fase 1, men kan nu høre til enten en frokost eller en takeaway-bestilling.
  Den registrerer gateway/betalingsmiljø, så Nets/Nexi-testbetaling kan skelnes fra en simuleret
  FakePaymentGateway-betaling.
- **Historisk kassetransaktion**: får markeringen takeaway og en afhentnings-HUB, der kan være
  "Ukendt".

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En logget ind gæst kommer fra åbning af appen til en bekræftet takeaway-bestilling
  på højst 4 trin (tælles i flowet). *Kilde: C4.*
- **SC-002**: 0 bestillinger vises for køkkenet uden en betaling, som backenden har verificeret
  hos den relevante gateway, og 0 betalinger giver mere end én bestilling i testene af afvisning,
  annullering, afventende status, manglende svar og gentagne eller samtidige bekræftelser.
  *Kilde: C2, C11.*
- **SC-003**: En ny betalt bestilling vises i køkkenets oversigt inden for 30 sekunder i 100 %
  af testene. *Kilde: INT, PF.*
- **SC-004**: Køkkenets produktionsliste for en dag stemmer i 100 % af testene med summen af de
  betalte bestillinger til den dag. *Kilde: INT (planlægning).*
- **SC-005**: Opslag af bestillinger og betalingsstatus svarer på under 2 sekunder (p95) i den
  samme belastningstest som fase 1 (mindst 22 transaktioner i minuttet). *Kilde: KD, C4.*
- **SC-006**: 100 % af appens takeaway-bestillinger har HUB, salgssted, gæstetype,
  betalingsmetode, gateway/betalingsmiljø, beløb, bestillings- og afhentningstidspunkt, status,
  kilde og Testbetaling (eller "Ukendt"). *Kilde: C5, C7.*
- **SC-007**: De importerede takeaway-data for september 2026 afstemmer med kassedataene:
  1.128 stk. og 45.100 kr. inkl. moms. *Kilde: KD-TA, C6.*
- **SC-008**: En pris, gæstetype eller et passeret tidspunkt sendt fra klienten ændrer i 100 %
  af testene hverken beløbet eller giver en gyldig bestilling. *Kilde: C5, C7.*
- **SC-009**: 100 % af vellykkede Nets/Nexi testbetalinger i web/PWA, iOS og Android-testforløb
  vender gæsten tilbage til appoplevelsen, og ordrebekræftelsen vises kun efter backendens
  verificering. *Kilde: C2, C12.*
- **SC-010**: Afvist, annulleret og afventende betaling giver i 100 % af testene ingen
  ordrebekræftelse og ingen synlig betalt bestilling for køkkenet på alle afprøvede platforme.
  *Kilde: C2, C11, C12.*
- **SC-011**: 100 % af Nets/Nexi-testbetalinger vises som "Testbetaling", og 100 % af
  FakePaymentGateway-betalinger vises som "Simuleret betaling" og kan ikke forveksles i
  registreringer. *Kilde: C2, C7, C11.*
- **SC-012**: PWA-demoen starter med Docker Compose og gennemfører bestilling, betaling og sikker
  tilbagevenden i browseren uden installation fra en appbutik. *Kilde: C10, C12.*
- **SC-013**: Køkkenpersonale kan gennemføre alle oversigtsopgaver fra US2 på tablet, herunder
  finde bestillinger, læse produktionssummer og opdatere status. *Kilde: C4, C7.*
- **SC-014**: Eksamensprojektet gennemfører 0 betalinger med rigtige penge og offentliggør 0 apps
  i Apple App Store eller Google Play. *Kilde: C7, C12.*
- **SC-015**: På alle afprøvede platforme giver udløbet eller manglende login 0 adgange til
  beskyttede takeaway-oplysninger; tokens eller loginoplysninger findes 0 gange i brugerflade,
  returadresse eller logs. *Kilde: C7, C12.*

---

## Assumptions

- Takeaway er dagens ret, som tilberedes og afhentes i kantinen i den valgte HUB (virksomhedsafklaring 10/12).
- En testpris på 40 kr. pr. portion kan bruges som fiktiv antagelse. Faktiske priser og eventuel gæstetyperabat skal bekræftes.
- Afhentning sker i intervaller på 15 minutter, bestillingsfristen er kl. 14.00 samme dag, og
  horisonten er 5 åbningsdage frem. Værdierne er testdata og ændres af admin.
- Der er ingen kapacitetsgrænse pr. afhentningsinterval i fase 2; ca. 51 retter pr. dag
  fordelt på tre HUB'er (KD-TA) giver ikke behov for det.
- En bestilling kan højst indeholde 20 stk. i alt. Kassedataene viser ca. 2,2 stk. pr. bestilling
  (KD-TA), så grænsen rammer kun fejlindtastninger og misbrug. Større bestillinger hører under
  mødeforplejning (fase 3).
- Personalet udleverer takeaway som i dag; den eneste nye handling er et tryk på "Klar" og
  "Udleveret" i oversigten. Hvordan bestillinger findes og udleveres i dag, er ikke kortlagt
  i BPMN as-is, som kun dækker frokostbetalingen.
- Testdata ved opstart dækker fiktiv dagens ret, afhentningsopsætning for
  HUB1–3 og en personalekonto pr. HUB (C10).
- Nets/Nexi testkortbetaling er tilgængelig; Apple Pay og MobilePay regnes ikke for aktiveret,
  før udbyderen og virksomhedens aftaler tillader dem. FakePaymentGateway kan bruges til tests og
  offline demo, og vises som simuleret.
- Native iOS- og Android-forløb kan afprøves i builds uden offentliggørelse i appbutikkerne.

## Ude af scope for fase 2

- Saldo, wallet og købekort (beslutning 2/12).
- Annullering, ændring og refusion af en betalt bestilling i appen; gæsten kontakter kantinen.
- QR-scanning ved afhentning (constitution "Afgrænsning": senere udvidelse).
- Kapacitetsstyring pr. afhentningsinterval, lagerstyring og allergenmærkning ud over
  beskrivelsen af retten.
- Push-notifikationer, mail eller SMS, når bestillingen er klar; status ses i appen.
- Mødeforplejning og lokalebooking (fase 3, kun arkitektur).
- Rapporter og dashboards i appen (kun i Tableau).
- Live-integration med kassesystemet og med den nuværende webshop/QuickPay.
- Rigtige betalinger; kun Nets/Nexi-testkortbetalinger og tydeligt mærkede simulationer er tilladt.
- Offentliggørelse i Apple App Store og Google Play; native build-forberedelse og afprøvning er
  fortsat omfattet.

---

## Clarifications

_Ingen afklaringer endnu. Kør `$speckit-clarify`, eller afklar de åbne spørgsmål nedenfor med
Madkastellet, før planen skrives._

Åbne spørgsmål (svarene er indtil videre antaget under Assumptions):

- Hvilke tidsrum og hvilken bestillingsfrist bruger Madkastellet i dag for takeaway?
- Skal interne gæster have en anden takeaway-pris end eksterne?
- Udleveres takeaway fra ét salgssted pr. HUB, og i HUB1 fra hvilket?

### Session 2026-12-08

- Constitutionens versionsforslag 2.1.0 tilføjer multiplatformkrav og præciserer Nets/Nexi-
  testkort, FakePaymentGateway og adskillelse mellem testbetaling og simulation. Denne spec
  bevarer FR-001–FR-032 og SC-001–SC-008 og tilføjer FR-033–FR-036 og SC-009–SC-015.
- Takeaway genbruger fase 1's login, gateway og platformforløb. PWA-demo og køkkenets tablet-
  oversigt er omfattet; appbutikspublicering og betaling med rigtige penge er uden for scope.

---

## Sporbarhed (kort oversigt)

| Problem fra analysen | Kilde | Løses af |
|---|---|---|
| Værdien ligger i bestilling og planlægning | INT | US1, US2, FR-005, FR-017–FR-019 |
| Køkkenet skal kende antallet pr. ret i forvejen | INT, KD-TA | US2, FR-018, SC-004 |
| Takeaway er forudbetalt og skal blive ved med at være det | INT, KD-TA | FR-002, FR-009–FR-011, FR-016 |
| Det skal være nemt for gæsten | PF | FR-007, SC-001 |
| Ingen ekstra personale | PF | FR-016, FR-019, FR-020 |
| Takeaway bogføres i HUB2 som mødemad; HUB kan ikke ses | KD-TA, GAP G6 | US5, FR-026, FR-029 |
| Ingen data om, hvad der ikke bliver hentet | GAP G4 | US3, FR-021 |
| Køb skal kunne fordeles på medarbejdere og gæster | PF | FR-008, FR-026 |
| Takeaway må ikke få sin egen betalingsløsning | AFG, C8 | FR-001, FR-002, FR-032 |
| Sikker betaling og takeaway på tværs af web og mobil | C2, C7, C12 | US1, FR-002, FR-009–FR-014, FR-030–FR-036, SC-009–SC-015 |

## Virksomhedens afklaringer 10. december 2026

Takeaway afhentes i kantinen i HUB1, HUB2 eller HUB3 og er altid dagens ret, tilberedt i den pågældende HUB. Gæsten vælger antal portioner, dag og tidspunkt; køkkenet ser betalte bestillinger og summerede portioner. Tidligere omtale af flere forskellige retter, et katalog på 10 varer eller afhentning i andre salgssteder er historisk og erstattes af denne afklaring.

Interne gæster er ansatte hos lejervirksomheder; virksomheden kan ikke dele medarbejdermailadresser. Demonstration bruger fiktive personer og domæner. Eksterne gæster er normalt sammen med en intern gæst, og få forventes selv at bruge appen. Om en intern gæst kan betale for eksterne gæster er uafklaret og implementeres ikke som et fast krav. Logo afventes fra marketing.

**Antagelser til afklaring:** takeaway-pris pr. gæstetype, bestillingsfrist, afhentningsintervaller og dagens menuindhold er ikke bekræftet. Tidligere demopriser og klokkeslæt er kun testdata.

## Afgrænset POC: virksomhedens afklaring 10. december 2026

Takeaway er dagens ret fra kantinen i HUB1, HUB2 eller HUB3 og tilknyttes ikke Kayīs eller Madboderne. Gæsten vælger HUB, portioner og tilgængelig afhentningstid, betaler forud og ser sin særskilte ordrebekræftelse og historik. Køkkenet ser kun ordrer med serververificeret betaling, summerer portioner og ændrer status fra betalt til klar og afhentet. Én betaling svarer til én bestilling. Kun den betalende bruger ser sin ordrebekræftelse; personale begrænses til tildelte HUBs, administratorer har adgang til alle.

**Demonstrationsantagelser, ikke virksomhedsdata:** retter og beskrivelser er fiktive; 65 kr. pr. portion, hverdage, afhentning 15–17 i intervaller på 30 minutter, bestillingsfrist 30 minutter og i dag plus syv kalenderdage er testværdier, som skal afklares. De konfigureres pr. HUB i `takeaway_settings`. Eksisterende frokostbetalinger og takeaway holdes adskilt. Bekræftelse kræver serververifikation af gatewayens betaling, beløb og reference.

### Kombineret køb

Gæsten kan vælge takeaway som et frivilligt tillæg til frokost eller købe takeaway separat. Ved samlet køb vælges én selvstændig afhentningsdato og ét tidspunkt i kantinen i frokostsalgsstedets HUB; takeaway tilføjes ikke automatisk til alle frokostdage. Backend kontrollerer tilgængelighed, antal og pris. Én verificeret betaling giver særskilte frokostbilletter og én takeaway-ordrebekræftelse; personalet ser kun betalte ordrer.

### Visuelle bekræftelser

Frokost og takeaway deler en kant-til-kant-baggrund med tydelig rolig bevægelse og berøringsreaktion for serververificerede aktive beviser. Takeaway anvender backendens dato i Europe/Copenhagen: betalt eller klar på afhentningsdatoen er aktiv; fremtidige, tidligere og afhentede ordrer er neutrale. Afhentede ordrer kan ikke se aktive ud. Takeaway bruger ikke frokostens lukketid. Brugeren vælger afhentningsdato før tidspunkt via samme komponent i begge købsflows. Reduced motion respekteres.

Dagligt farveskift, animation og interaktion kan gøre statiske screenshots lettere at opdage; de forhindrer ikke skærmoptagelse, genbrug eller andet misbrug.

### Afventende betaling og profil (POC-afslutning)
Gæsten kan genoptage et afventende betalingsforsøg eller bede backend afslutte det. Backend skal kontrollere gateway, betalingsreference, beløb, valuta og eventuel opkrævning før et nyt forsøg tillades. Ukendt status forbliver afventende. Mine køb opdeles i aktive, kommende og historik; kombinerede køb har én betalingskvittering.
