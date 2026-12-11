# Feature Specification: Fase 1 – Frokostbetaling med digital betalingsbekræftelse

**Feature Branch**: `001-frokostbetaling`
**Created**: 2026-12-04
**Updated**: 2026-12-11 (feedback fra Martine på PoC: ingen gæstetyper, gæster som tilkøb, billet hele dagen, ugens menu, ingen nedtælling). Tidligere: 2026-12-07 (tilpasset constitution 2.0.0; rettet efter analyze af plan og tasks)
**Status**: Draft
**Constitution**: v2.0.0 (versionsforslag, afventer gruppens godkendelse; senest vedtagne version er 1.0.0)
**Input**: User description: "Fase 1: Gæsten opretter en profil, vælger en standard-HUB og betaler direkte for sit måltid med kort, Apple Pay eller MobilePay via Nets testmiljø. Appen har ingen saldo eller wallet. Efter den bekræftede betaling viser appen en digital betalingsskærm, som gæsten kan vise ved buffeten. Admin vedligeholder kun stamdata og bekræfter gæstetyper. Data skal kunne bruges i Tableau og sammenlignes med de historiske kassedata."

---

## Kildenøgle (constitution princip 1)

Hvert krav i denne spec har en henvisning til den kilde, det løser et problem fra. Krav, der kun
følger af en regel i constitution, henviser til princippet (fx **C3**), men skal stadig løse et
dokumenteret problem.

| Nøgle | Kilde |
| --- | --- |
| **PF** | Problemformuleringen (constitution, afsnittet "Problemformulering") |
| **INT** | Interview med Martine og Katrine, HUB1, 26/11-2026 |
| **BPMN** | BPMN as-is "Betaling i kantinen", version 2 (`bpmn/bpmn-asis-betaling.png`). Waste-trin: *Modtag betaling* (nødvendig waste), *Udskriv papirbillet*, *Kontrollér billetboks ved stikprøve*, *Henvis gæst til kassen*, *Afstem kassesalg mod optankninger manuelt* |
| **GAP G1–G6** | Gap-analyse "Betalingskontrol i Madkastellet": G1 intet fast kontrolpunkt, G2 kokke kontrollerer manuelt, G3 intet digitalt betalingsbevis, G4 ingen data om bortfald, G5 gæsteflow i spidsen, G6 ingen samlet styring på tværs af HUB'er |
| **KD** | Madkastellets kassedata sep–okt 2026 og `Prisoversigt.xlsx` |
| **FB** | Feedback fra Martine (Madkastellet) på PoC'en, 11/12-2026 (se Clarifications, session 2026-12-11) |
| **C1–C12** | Principperne i constitution v2.0.0 |

Tal fra interviewet er **Madkastellets estimater** (C5).

---

## Hvad fase 1 løser, og hvad den ikke løser

Fase 1 giver gæsten en nem digital betaling og et synligt, digitalt betalingsbevis, der erstatter
papirbilletten. Betalingsbeviset er en betalingsskærm med dato, salgssted og et visuelt udtryk,
der skifter fra dag til dag, så ældre skærmbilleder er lettere at genkende (C3).

Fase 1 indfører **ikke** en fast, automatisk kontrol ved buffeten. QR-scanning og registrering af
den faktiske udlevering er en mulig senere udvidelse, som beskrives i TO-BE, men ligger uden for
prototypen (constitution "Afgrænsning"). Det betyder:

- Et skærmbillede fra samme dag kan stadig kopieres og vises af en anden gæst.
- Appen registrerer betalinger, men ikke udleveringer. Betalingsgraden kan derfor ikke måles ud
  fra appdata alene (C6).
- Gap G1 (intet fast kontrolpunkt) og G4 (ingen data om bortfald) løses kun delvist. Det skal
  fremgå af rapporten.

---

## User Scenarios & Testing *(mandatory)*

> MVP for fase 1 er User Story 1 + 2 tilsammen: en betaling, der først bekræftes, når backenden
> har verificeret den hos Nets, og en betalingsskærm, gæsten kan vise ved buffeten. Hver historie
> kan stadig testes for sig.

### User Story 1 – Gæsten betaler for sin frokost via Nets (Priority: P1)

En medarbejder åbner appen, vælger frokost på sit salgssted, tager eventuelt eksterne gæster med
og betaler med kort, Apple Pay eller MobilePay i Nets testmiljø. Appen viser først frokosten som betalt, når backenden har verificeret
betalingen hos Nets. Der er ingen saldo at tanke op.

**Kilder:** PF ("nemt for gæsterne at betale"), INT (ubetalt, fordi det er nemt at lade være),
BPMN (*Modtag betaling*), GAP G3, G5, C2, C4, C7.

**Why this priority**: Uden en verificeret digital betaling er der ikke noget at vise ved
buffeten. Betalingen er grundlaget for resten af fase 1.

**Independent Test**: Log ind som testgæst, betal en frokost i Nets testmiljø og se, at appen
først viser betalingen som bekræftet efter backendens verificering; afvis og annullér en betaling
og se, at der ikke vises en bekræftelse.

**Acceptance Scenarios**:

1. **Given** en logget ind gæst med en standard-HUB, **When** gæsten vælger frokost og gennemfører
   betalingen, og backenden har verificeret den hos Nets, **Then** vises frokosten som betalt,
   og betalingsskærmen åbnes.
2. **Given** en gæst er i gang med at betale, **When** betalingen afvises eller annulleres,
   **Then** vises ingen betalingsbekræftelse, og gæsten får en besked om, hvad der gik galt, og
   hvad gæsten kan gøre nu (fx prøve igen eller vælge en anden betalingsmetode).
3. **Given** klienten melder "betaling gennemført", men backenden har ikke verificeret betalingen
   hos Nets, **When** gæsten venter, **Then** vises ingen betalingsbekræftelse, og appen viser,
   at betalingen afventer bekræftelse.
4. **Given** Nets sender eller returnerer den samme bekræftelse flere gange, **When** backenden
   behandler dem, **Then** findes der præcis én gemt betalingsbekræftelse.
5. **Given** Nets svarer ikke inden for timeouten, **When** gæsten venter, **Then** står
   betalingen som afventende, der vises ingen bekræftelse, og gæsten trækkes ikke to gange, hvis
   gæsten prøver igen.

---

### User Story 2 – Gæsten viser sin betalingsskærm ved buffeten (Priority: P1)

Efter en bekræftet betaling åbner gæsten en tydelig, interaktiv betalingsskærm på mobilen og
viser den ved buffeten. Skærmen viser "Testbetaling", dato, salgssted, antal personer (medarbejderen
og eventuelle gæster) og dagens visuelle udtryk. Billetten gælder hele dagen og kan vises igen, fx
hvis medarbejderen går op en gang til (FB). Der er ingen nedtælling på skærmen (FB).
Kokkene har intet obligatorisk trin; de kan se skærmen, men skal ikke godkende noget.

**Kilder:** PF ("svært at lade være", "uden ekstra personale"), INT (ingen fast kontrol,
stikprøver, kokketid er for dyr), BPMN (*Udskriv papirbillet*, *Kontrollér billetboks ved
stikprøve*), GAP G2, G3, C3, C4.

**Why this priority**: Betalingsskærmen er det synlige bevis, der erstatter papirbilletten, og
det, gruppen demonstrerer på en iPhone.

**Independent Test**: Efter en godkendt testbetaling åbnes betalingsskærmen på en iPhone; dato,
salgssted, "Testbetaling" og dagens visuelle udtryk tjekkes. Den næste dag (eller med en
testdato) tjekkes, at udtrykket er et andet.

**Acceptance Scenarios**:

1. **Given** en gæst med en bekræftet betaling fra i dag, **When** gæsten åbner betalingsskærmen,
   **Then** viser den "Testbetaling", dato, salgssted og dagens visuelle udtryk tydeligt og på
   afstand.
2. **Given** betalingsskærmen er åben, **When** gæsten rører ved den, **Then** reagerer den
   synligt (den er interaktiv), så den kan skelnes fra et stillestående skærmbillede.
3. **Given** to forskellige dage, **When** betalingsskærmen åbnes, **Then** er det visuelle
   udtryk forskelligt.
4. **Given** en gæst har betalt, men lukker appen, **When** gæsten åbner appen igen samme dag,
   **Then** kan gæsten finde sin betalte frokost og åbne betalingsskærmen igen – også flere gange,
   fx hvis gæsten går op igen senere på dagen (FB).
4a. **Given** en medarbejder har betalt for sig selv og to gæster, **When** betalingsskærmen
   åbnes, **Then** viser den "1 + 2 gæster" tydeligt, så kassen kan tælle personerne (FB).
5. **Given** en betaling fra en tidligere dag, **When** gæsten ser sine køb, **Then** vises købet
   i historikken, men betalingsskærmen kan ikke åbnes for den.
6. **Given** en betaling, der ikke er bekræftet, **When** gæsten forsøger at åbne
   betalingsskærmen, **Then** vises den ikke.

---

### User Story 3 – Profil, standard-HUB, gæster og den rigtige pris (Priority: P2)

Kun medarbejdere hos lejerne har en profil. En medarbejder opretter en profil med sin arbejdsmail,
vælger sin standard-HUB og betaler altid medarbejderprisen. Eksterne gæster har ikke login; en
medarbejder inviterer dem ved at tilføje dem som tilkøb til sin egen frokost, og betaler gæsteprisen
for hver (FB). Ingen kan selv vælge pris ved et køb.

**Kilder:** PF ("køb fordelt på medarbejdere og gæster"), INT (ønske om opdeling på medarbejder
og gæst), KD (medarbejderfrokost 30,95 kr.), FB (ingen separate logins for interne og eksterne,
gæster som tilkøb, gæstepris 60,95 kr.), C5, C7.

**Why this priority**: Opdelingen på medarbejdere og gæster er det datagrundlag, ledelsen
efterspørger. Med gæster som tilkøb bliver opdelingen registreret uden et ekstra login for gæsten,
og der er ingen gæstetype, man kan snyde med.

**Independent Test**: Opret en profil med en lejermail og se medarbejderprisen; forsøg med en
privat mail og se, at det afvises; køb frokost med to gæster og se, at beløbet er 30,95 + 2 × 60,95
kr.; forsøg at sende en pris eller gæstetype fra klienten og se, at det afvises.

**Acceptance Scenarios**:

1. **Given** en ny bruger med en mail på et aktivt lejerdomæne, **When** brugeren opretter en profil
   og vælger en standard-HUB, **Then** er brugeren medarbejder, og standard-HUB'en er forvalgt ved
   næste køb.
2. **Given** en mail, der ikke ligger på et aktivt lejerdomæne, **When** brugeren forsøger at oprette
   en profil, **Then** afvises det med en besked om at bruge arbejdsmailen; gæster skal ikke have en
   profil.
3. **Given** en medarbejder, **When** medarbejderen køber frokost uden gæster, **Then** beregnes
   medarbejderprisen.
4. **Given** en medarbejder vælger 1–5 gæster, **When** medarbejderen betaler, **Then** beregner
   serveren medarbejderprisen plus gæsteprisen pr. gæst, og antallet gemmes på købet.
5. **Given** en medarbejder sender en pris eller gæstetype med sit køb eller vælger flere end 5
   gæster, **When** serveren modtager købet, **Then** afvises det med 400.
6. **Given** en medarbejder skifter standard-HUB, **When** medarbejderen køber næste gang, **Then**
   er den nye HUB forvalgt, og medarbejderen kan vælge salgssted inden for HUB'en.

---

### User Story 4 – Admin vedligeholder stamdata (Priority: P3)

Admin vedligeholder HUB'er, salgssteder, produkter, medarbejder- og gæstepriser, lejere med
maildomæner og kan hente ugens menu igen. Admin har ingen rapporter eller dashboards i appen.

**Kilder:** GAP G6 (ingen samlet styring på tværs af HUB'er), C7, constitution "Afgrænsning".

**Why this priority**: Systemet kan køre på testdata fra opstarten (C10), men Madkastellet skal
selv kunne ændre priser og salgssteder uden en udvikler.

**Independent Test**: Log ind som admin, ret gæsteprisen på frokost, og se at det næste køb med
gæster bruger den nye pris, mens tidligere betalinger beholder deres beløb.

**Acceptance Scenarios**:

1. **Given** en admin, **When** admin opretter eller ændrer en HUB, et salgssted, et produkt
   eller en pris, **Then** bruges ændringen ved næste køb, og tidligere betalinger er uændrede.
2. **Given** en ny lejer, **When** admin tilføjer lejerens maildomæne, **Then** kan lejerens
   medarbejdere oprette en profil med deres arbejdsmail.
3. **Given** en gæst eller personale, **When** de forsøger at ændre stamdata, **Then** afvises
   forsøget med 403 (forkert rolle).
4. **Given** en bruger uden gyldigt login, **When** brugeren kalder et beskyttet endpoint,
   **Then** afvises kaldet med 401.

---

### User Story 5 – Ledelsen får et datagrundlag i Tableau (Priority: P3)

Madkastellets historiske kassedata for september og oktober 2026 importeres, og et
Tableau-dashboard sammenligner det registrerede frokostsalg på tværs af HUB1, HUB2 og HUB3.
Betalinger fra appen registreres med de samme oplysninger og kan trækkes ud til Tableau uden
manuel bearbejdning, adskilt fra de historiske data.

**Kilder:** PF ("datagrundlag, der viser køb fordelt på medarbejdere og gæster"), INT (succes =
det kan ses i økonomien), BPMN (*Afstem kassesalg mod optankninger manuelt*), GAP G4, G6, KD,
C5, C6.

**Why this priority**: Dashboardet viser frokostsalgets størrelse og spidsbelastning og er
grundlaget for en senere før/efter-måling. Det kræver, at importen og registreringen virker.

**Independent Test**: Importér kassesystemets eksportfiler, gennemfør et par testbetalinger, og
åbn udtrækket i Tableau: de fire visninger vises for alle tre HUB'er, appdata og historiske data
kan skelnes, og septembertallene afstemmer med kassedataene.

**Acceptance Scenarios**:

1. **Given** en betaling fra appen, **When** den registreres, **Then** har den HUB, salgssted,
   gæstetype, betalingsmetode, beløb, tidspunkt, Kilde = App og Testbetaling = Ja.
2. **Given** kassesystemets eksportfiler for september og oktober 2026, **When** de importeres,
   **Then** har de Kilde = Historisk import, oplysninger, der ikke findes, står som "Ukendt", og
   ingen transaktioner fra appen ændres.
3. **Given** den samme fil importeres to gange, **When** importen kører, **Then** opstår der ingen
   dubletter.
4. **Given** de importerede septemberdata, **When** de summeres, **Then** viser de 25.458
   registrerede frokoster og 813.675,50 kr. i frokostomsætning inkl. moms.
5. **Given** dashboardet i Tableau, **When** det åbnes, **Then** indeholder det visningerne a–d
   fra FR-027 for HUB1, HUB2 og HUB3, og det fremgår, at HUB1 omfatter Kantinen, Kayīs og
   Madboderne.
6. **Given** Tableau, **When** Tableau henter data, **Then** kan Tableau kun læse og ikke skrive.

---

### User Story 6 – Medarbejderen ser ugens menu (Priority: P3)

Medarbejderen kan se ugens menu (mandag–fredag) og næste uges menu i appen, og dagens ret vises,
når der købes frokost. Menuen hentes automatisk fra Madkastellets menukilde (et API) hver søndag
for den kommende uge (FB).

**Kilder:** FB ("tilføj ugens menukort, fx via et API, der henter menuen hver søndag"), C4, C8.

**Why this priority**: Menuen gør appen til noget, medarbejderen åbner af sig selv, men betaling og
betalingsskærm virker uden den.

**Independent Test**: Åbn *Ugens menu* og se mandag–fredag med dagens ret fremhævet; kør
søndagsjobbet og se, at næste uges menu er hentet; lad menukilden fejle og se en dansk besked i
stedet for en fejl.

**Acceptance Scenarios**:

1. **Given** en logget ind medarbejder, **When** medarbejderen åbner *Ugens menu*, **Then** vises
   ugens retter mandag–fredag, og dagens ret er fremhævet; næste uge kan vælges.
2. **Given** det er søndag (dansk tid), **When** jobbet kører, **Then** hentes næste uges menu fra
   menukilden én gang og gemmes pr. dag.
3. **Given** menukilden svarer ikke, **When** menuen vises, **Then** står der, at menuen ikke kunne
   hentes, og køb af frokost virker som normalt.
4. **Given** en admin, **When** admin trykker *Hent denne og næste uge*, **Then** hentes menuen igen
   fra menukilden.

---

### Edge Cases

- **Gentagen bekræftelse fra Nets**: giver præcis én gemt betalingsbekræftelse (C2).
- **Samtidige bekræftelser af samme betaling**: giver præcis én gemt betalingsbekræftelse (C2,
  C11).
- **Nets eller databasen svarer ikke**: betalingen står som "afventer", der vises ingen
  bekræftelse, og der opstår ingen ugyldig betaling. Gæsten trækkes ikke to gange, hvis gæsten
  prøver igen (C2, C10).
- **Gæsten tager et skærmbillede af betalingsskærmen og deler det**: dato og dagens visuelle
  udtryk gør skærmbilleder fra tidligere dage lette at genkende, og et stillestående billede
  reagerer ikke på berøring. Et skærmbillede fra samme dag kan stadig bruges; det er en kendt
  begrænsning i fase 1 (C3).
- **Betalt frokost, der ikke bliver hentet**: betalingsskærmen kan åbnes resten af betalingsdagen
  (dansk tid); derefter bortfalder frokosten uden refusion (Clarifications 2026-12-04).
- **Medarbejderen går op to gange samme dag**: det er tilladt; den samme billet kan vises igen
  hele dagen (FB).
- **Gæsten betaler til ét salgssted og spiser på et andet**: skærmen viser salgsstedet, men fase 1
  kontrollerer det ikke. En kontrol hører til den senere udvidelse.
- **Skift mellem sommer- og vintertid (25. oktober 2026)**: kl. 11.30 dansk tid gemmes som
  09.30 UTC før og 10.30 UTC efter skiftet og vises som kl. 11.30 begge gange (C5).
- **Ekstern gæst uden medarbejder**: kan ikke oprette en profil og betaler ved kassen som i dag;
  normalt tilføjes gæsten af den medarbejder, der har inviteret (FB).
- **Medarbejder betaler for gæster, der ikke kommer**: frokosterne bortfalder ved dagens slutning
  uden refusion, som for medarbejderens egen frokost.
- **Menukilden svarer ikke eller giver et ukendt format**: menuen vises ikke, jobbet prøver igen
  næste time, og køb virker som normalt (C10).
- **Admin ændrer prisen midt i frokosten**: allerede betalte frokoster beholder deres beløb.
- **Gæst uden smartphone eller med død telefon**: betaler ved den eksisterende kasse som i dag
  (Clarifications 2026-12-04).

---

## Requirements *(mandatory)*

### Functional Requirements

#### Profil, medarbejdere og gæster

- **FR-001**: Systemet SKAL lade en medarbejder hos en lejer oprette en profil med en mail på et
  aktivt lejerdomæne og logge ind. Andre mails SKAL afvises med en dansk besked. *Kilde: PF, FB,
  C7.*
- **FR-002**: Gæsten SKAL kunne vælge og ændre en standard-HUB (HUB1, HUB2 eller HUB3), som er
  forvalgt ved køb. Gæsten SKAL kunne vælge salgssted inden for HUB'en (HUB1: Kantinen, Kayīs,
  Madboderne). *Kilde: KD (3 HUB'er, 5 salgssteder), C9.*
- **FR-003**: Der SKAL ikke være separate interne og eksterne brugere eller gæstelogin. Alle med
  login er medarbejdere og betaler medarbejderprisen. Eksterne gæster har ikke login; en medarbejder
  SKAL kunne tilføje 0–5 gæster som tilkøb til sin frokost til gæsteprisen pr. gæst. Antal gæster og
  gæstens stykpris SKAL gemmes på købet. *Kilde: INT (opdeling medarbejder/gæst), FB, KD, C7.*
- **FR-004**: Prisen og gæstetypen MÅ IKKE kunne vælges eller sendes med ved et køb; serveren SKAL
  beregne beløbet som medarbejderpris + antal gæster × gæstepris. Klienten sender kun antal gæster.
  *Kilde: C5, C7.*

#### Betaling

- **FR-005**: Medarbejderen SKAL kunne betale for sin frokost og eventuelle gæsters frokoster i én
  betaling direkte med kort, Apple Pay eller MobilePay via Nets testmiljø. Systemet MÅ IKKE have en saldo eller wallet. *Kilde: PF, INT, BPMN (Modtag
  betaling), C2, C7.*
- **FR-006**: Betalingsskærmen SKAL kunne nås på **højst 3 trin** fra åbning af appen for en
  logget ind gæst med standard-HUB: (1) vælg frokost (og evt. antal gæster), (2) vælg betalingsmetode og tryk "Betal",
  (3) godkend i Nets' betalingsvindue (kort, Apple Pay eller MobilePay). Betalingsskærmen vises
  derefter automatisk. Første gang kortdata skal tastes ind, tæller indtastningen hos Nets som en
  del af trin 3. *Kilde: PF ("nemt at betale"), GAP G5, C4.*
- **FR-007**: Backenden SKAL verificere betalingens status hos Nets og knytte bekræftelsen til den
  rigtige transaktion, før appen viser frokosten som betalt. En besked fra klienten er ikke nok.
  *Kilde: C2.*
- **FR-008**: En afvist, afventende eller annulleret betaling MÅ IKKE vise en bekræftelse eller
  åbne betalingsskærmen. *Kilde: C2.*
- **FR-009**: Gentagne eller samtidige bekræftelser af samme betaling SKAL føre til præcis én gemt
  betalingsbekræftelse. *Kilde: C2, C11.*
- **FR-010**: Alle betalinger SKAL gennemføres i Nets testmiljø og vises tydeligt som
  "Testbetaling". Der MÅ IKKE bruges rigtige penge. Vores server MÅ IKKE håndtere kortdata, kun
  tokens og betalingsstatus fra Nets. *Kilde: C7.*
- **FR-011**: API'et SKAL have timeouts mod Nets og databasen, så et manglende svar aldrig giver en
  ugyldig betaling. Kritiske fejl SKAL logges med tidspunkt og en reference til transaktionen
  uden følsomme oplysninger. *Kilde: C7, C10.*
- **FR-012**: Planen SKAL angive for kort, Apple Pay og MobilePay, hvad der testes i Nets
  testmiljø, hvad der eventuelt simuleres, og hvad der er udskudt. *Kilde: C7.*

#### Digital betalingsbekræftelse

- **FR-013**: Efter en bekræftet betaling SKAL gæsten kunne åbne en tydelig, interaktiv
  betalingsskærm på mobilen, der viser "Testbetaling", dato, salgssted og antal personer (fx
  "1 + 2 gæster"), og som kan læses på afstand. Skærmen MÅ IKKE have en nedtælling; den viser
  dagens klokkeslæt. *Kilde: BPMN (Udskriv papirbillet), GAP G3, FB, C3, C4.*
- **FR-014**: Betalingsskærmens visuelle udtryk BØR skifte fra dag til dag, så skærmbilleder fra
  tidligere dage er lette at genkende. *Kilde: C3.*
- **FR-015**: Betalingsskærmen SKAL reagere synligt på berøring, så den kan skelnes fra et
  stillestående skærmbillede. *Kilde: C3 ("interaktiv betalingsskærm").*
- **FR-016**: Gæsten SKAL kunne se sine betalte frokoster og åbne betalingsskærmen igen efter at
  have lukket appen. Billetten gælder hele betalingsdagen (dansk tid) og kan vises flere gange, fx
  hvis medarbejderen går op igen. Derefter vises købet kun i historikken, og frokosten bortfalder
  uden refusion. *Kilde: INT (det skal være nemt at betale), FB, Clarifications 2026-12-04, C3.*
- **FR-017**: Frokostflowet MÅ IKKE forudsætte scanning eller et særskilt godkendelsestrin for
  kokkene. Appen registrerer betalingens status, men ikke den fysiske udlevering. *Kilde: INT
  (kokketid er for dyr), GAP G2, C3.*
- **FR-018**: Demoen SKAL vise, hvordan gæsten kan fremvise betalingsskærmen ved buffeten, på en
  iPhone i browseren. *Kilde: C3, constitution "Afgrænsning" og "Teknologiske rammer".*
- **FR-019**: En gæst uden smartphone eller med død telefon betaler ved den eksisterende kasse
  som i dag. Fase 1 MÅ IKKE give kokkene en ny opgave for disse gæster. *Kilde: Clarifications
  2026-12-04, PF ("uden ekstra personale"), C4.*

#### Ydeevne

- **FR-020**: Egne API-kald til opslag af betalingsstatus SKAL svare på under 2 sekunder (p95)
  ved mindst det dobbelte af spidsbelastningen (ca. 11 transaktioner i minuttet kl. 11.30–11.44
  pr. kassedata, dvs. mindst 22 i minuttet). Planen SKAL beskrive målingen med k6. *Kilde: KD,
  GAP G5, C4.*

#### Administration (kun stamdata)

- **FR-021**: Admin SKAL kunne oprette, ændre og deaktivere HUB'er, salgssteder, produkter og
  priser pr. pristype (medarbejderpris og gæstepris). En prisændring MÅ IKKE ændre beløbet på allerede gennemførte betalinger.
  *Kilde: GAP G6, KD (Prisoversigt), C7.*
- **FR-022**: Admin SKAL kunne vedligeholde lejere og deres maildomæner, som afgør, hvem der kan
  oprette en profil. *Kilde: FB, C7.*
- **FR-023**: Appen MÅ IKKE indeholde rapporter eller dashboards; rapportering sker kun i Tableau.
  *Kilde: constitution "Afgrænsning".*

#### Data, import og Tableau

- **FR-024**: Systemet SKAL registrere betalinger med HUB, salgssted, betalingsmetode, beløb,
  tidspunkt, kilde og Testbetaling i hver sit felt. I udtrækket til Tableau SKAL et frokostkøb med
  gæster deles i medarbejderens frokost og gæsternes frokoster (antal og beløb), så køb kan
  fordeles på medarbejdere og gæster. Ukendte oplysninger i importerede data
  registreres som "Ukendt". *Kilde: PF, INT, C5.*
- **FR-025**: Tidspunkter SKAL gemmes i UTC og vises i dansk tid. *Kilde: KD (tidsskifte
  25/10-2026), C5.*
- **FR-026**: Systemet SKAL kunne importere kassesystemets eksportfiler for september og oktober
  2026 som historiske data med Kilde = Historisk import. En import MÅ IKKE ændre eller blandes
  sammen med appdata, og den samme fil MÅ IKKE give dubletter. *Kilde: BPMN (afstemning),
  INT (succes ses i økonomien), KD, C5, C6.*
- **FR-027**: Tableau-dashboardet SKAL sammenligne det registrerede frokostsalg på tværs af HUB1,
  HUB2 og HUB3 ud fra kassedataene og indeholde fire visninger:
  **a.** frokostomsætning inkl. moms pr. HUB i september 2026;
  **b.** antal registrerede frokoster pr. HUB i september 2026;
  **c.** antal registrerede frokoster pr. måned og pr. HUB i september og oktober 2026;
  **d.** kasseaktivitet pr. kvarter og pr. HUB i september 2026 fra kl. 11.00 til 13.59
  (dansk tid), dvs. 12 kvarterer pr. HUB.
  Det SKAL fremgå, at HUB1 omfatter Kantinen, Kayīs og Madboderne, mens HUB2 og HUB3 hver omfatter
  én kantine. *Kilde: PF, INT, GAP G6, KD, C6.*
- **FR-028**: Data SKAL kunne trækkes ud til Tableau uden manuel bearbejdning, fx med en
  CSV-eksport eller et view, der kun kan læses fra. Tableau MÅ IKKE have skriveadgang. *Kilde:
  PF, C5, C6.*
- **FR-029**: Datagrundlaget SKAL indeholde antal betalte frokoster pr. HUB, salgssted og dag, så
  det ved en eventuel pilot kan sammenholdes med en særskilt optælling af udleverede frokoster.
  Appen måler ikke selv betalingsgraden, fordi udleveringer ikke registreres i fase 1. *Kilde:
  BPMN (ubetalte måltider efterlader intet spor), GAP G4, C6.*

#### Generelt

- **FR-030**: Adgangen SKAL styres med rollerne Gæst, Personale og Admin. Manglende eller ugyldigt
  login SKAL give 401, og en forkert rolle SKAL give 403. Personale-rollen har ingen opgaver i
  fase 1 og bruges til takeaway i fase 2. Alt input SKAL valideres på serveren. *Kilde: C7.*
- **FR-031**: Brugerfladen SKAL være på dansk og fungere på mobil, tablet og computer.
  Fejlbeskeder SKAL sige, hvad der gik galt, og hvad brugeren skal gøre nu. *Kilde: C4.*
- **FR-032**: Løsningen MÅ IKKE give køkkenpersonalet nye opgaver i forhold til BPMN as-is. For
  gæster, der betaler i appen, erstatter betalingsskærmen trinet *Udskriv papirbillet*.
  *Kontrollér billetboks ved stikprøve* bliver frivilligt: kokkene kan se på skærmen, men skal
  ikke godkende noget. *Kilde: PF ("uden ekstra personale"), INT, BPMN, GAP G2, C3, C4.*

#### Ugens menu

- **FR-033**: Appen SKAL vise ugens menu (mandag–fredag) og næste uges menu, og dagens ret SKAL
  vises, når medarbejderen køber frokost. *Kilde: FB, C4.*
- **FR-034**: Menuen SKAL hentes fra en menukilde bag et interface (adapter), så et rigtigt menu-API
  kan kobles på uden at ændre forretningslogikken. Et job SKAL hente næste uges menu hver søndag
  (dansk tid) og gemme den pr. dag. Admin SKAL kunne hente menuen igen manuelt. *Kilde: FB, C8,
  C10.*
- **FR-035**: Hvis menukilden ikke svarer, SKAL appen vise en dansk besked, og køb af frokost SKAL
  virke som normalt. *Kilde: C4, C10.*

### Key Entities *(include if feature involves data)*

- **Bruger**: en person med login og én rolle (Gæst = medarbejder hos en lejer, Personale, Admin)
  og en standard-HUB. Der er ingen gæstetype på brugeren (FB).
- **Lejer**: en virksomhed i HUB'erne; har de maildomæner, der må oprette en profil.
- **HUB**: HUB1, HUB2, HUB3. Har et eller flere salgssteder.
- **Salgssted**: Kantinen, Kayīs, Madboderne (HUB1) og Kantinen (HUB2, HUB3). Selvstændig entitet.
- **Produkt**: fx Frokost. **Pris**: beløb i øre pr. produkt og pristype (medarbejderpris eller
  gæstepris), med gyldighedsperiode.
- **Frokostkøb**: medarbejderens frokost plus 0–5 gæster, med gæstens stykpris og betalingsdagen.
- **Menudag**: dato, ret, beskrivelse, kilde og hentetidspunkt for én dag i ugens menu.
- **Betaling**: ét frokostkøb betalt af én medarbejder; bruger, HUB, salgssted, pristype, betalingsmetode,
  beløb i øre, status (afventer, bekræftet eller ikke gennemført med årsagen afvist, annulleret eller udløbet), Nets' reference, tidspunkt,
  kilde = App, Testbetaling = Ja.
- **Betalingsbekræftelse**: den verificerede bekræftelse fra Nets; højst én pr. betaling.
- **Historisk kassetransaktion / importkørsel**: salg fra kassesystemets eksportfiler med
  kilde = Historisk import; adskilt fra appdata.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En logget ind gæst kommer fra åbning af appen til betalingsskærmen på højst 3 trin
  (tælles i flowet). *Kilde: C4.*
- **SC-002**: Egne API-kald til opslag af betalingsstatus svarer på under 2 sekunder (p95) i en
  k6-belastningstest med mindst 22 transaktioner i minuttet. *Kilde: KD, C4.*
- **SC-003**: 0 betalingsbekræftelser vises uden en betaling, som backenden har verificeret hos
  Nets, og 0 betalinger får mere end én gemt betalingsbekræftelse i de automatiske tests
  (afvist, annulleret, afventende, manglende svar, gentagne og samtidige bekræftelser). *Kilde:
  C2, C11.*
- **SC-004**: Køkkenpersonalet har intet obligatorisk kontroltrin, og ingen ny opgave er tilføjet i
  forhold til BPMN as-is. *Kilde: INT, BPMN, GAP G2, C3.*
- **SC-005**: Betalingsskærmen er demonstreret på en iPhone efter en godkendt testbetaling i Nets
  testmiljø med dato, salgssted, "Testbetaling" og dagens visuelle udtryk. *Kilde: C3, C11.*
- **SC-006**: 100 % af betalinger fra appen har HUB, salgssted, betalingsmetode, beløb, tidspunkt,
  Kilde = App og Testbetaling = Ja, og køb med gæster er delt i medarbejder og gæster i udtrækket.
  *Kilde: C5.*
- **SC-007**: De importerede septemberdata afstemmer med kassedataene: 25.458 frokoster og
  813.675,50 kr. inkl. moms, og dashboardets visning d viser 12 kvarterer pr. HUB. *Kilde: KD, C6.*
- **SC-008**: I 100 % af testene betaler en medarbejder medarbejderprisen plus gæsteprisen pr.
  gæst, og en mail uden for lejernes domæner kan ikke oprette en profil. *Kilde: FB, C7.*
- **SC-009**: Ved en senere pilot kan betalingsgraden måles som betalte frokoster fra appen i
  forhold til en særskilt optælling af udleverede frokoster; gap-analysens forslag til mål er
  under 2 % ubetalte (mod 5–10 % i dag, Madkastellets estimat). *Kilde: GAP G1 (KPI), C6. Målet
  skal aftales med Madkastellet.*
- **SC-010**: Ugens menu vises for mandag–fredag, og søndagsjobbet henter næste uges menu i de
  automatiske tests. *Kilde: FB.*

---

## Assumptions

- Prisen er fast pr. frokost: medarbejderpris 30,95 kr. (Prisoversigt.xlsx) og gæstepris 60,95 kr.
  (FB) inkl. moms; der vejes eller tælles ikke.
- Én betaling dækker medarbejderens frokost og højst 5 gæster, som medarbejderen har inviteret.
- Madkastellets menu-API kendes ikke endnu. Prototypen bruger en testkilde med faste retter og et
  HTTP-format (`GET ?from=&to=` → `{date, title, description}`), der kan tilpasses det rigtige API.
- Nets testmiljø understøtter kort; i hvilket omfang Apple Pay og MobilePay kan testes, eller skal
  simuleres, afklares i planen (FR-012).
- Oprettelse af en profil kræver, at admin har registreret lejernes maildomæner som stamdata.
  Mailadressen verificeres ikke i prototypen; det er en kendt begrænsning (se Clarifications
  2026-12-11).
- Testdata ved opstart dækker HUB1–3, alle salgssteder, produkter med priser, ugens menu og
  testbrugere for hver rolle (C10).
- Demoen køres som PWA i browseren, også på iPhone via en adresse, telefonen kan nå (C10).

## Ude af scope for fase 1

- QR-scanning, scannerenheder og registrering af den faktiske udlevering (mulig senere udvidelse,
  beskrives i TO-BE; constitution "Afgrænsning").
- Saldo, wallet, optankning og købekort (beslutning 2/12; Madkastellets ønske om wallet
  begrundes i rapporten).
- Takeaway (fase 2, egen spec) samt mødeforplejning og lokalebooking (fase 3, kun arkitektur).
- Rapporter og dashboards i appen (kun i Tableau).
- Live-integration med kassesystemet (kun import af eksportfiler).
- Selvbetjeningstablet til gæster uden app (gap-analysens tiltag 7); gæster uden smartphone
  bruger den eksisterende kasse (FR-019).
- Rigtige betalinger (kun Nets testmiljø).

---

## Clarifications

### Session 2026-12-04

- Q: Hvor længe er en betalt, ikke hentet frokost gyldig, og hvad sker der så? → A: Den gælder
  resten af dagens frokostservering på betalingsdagen og bortfalder derefter uden refusion.
- Q: Må en frokost betalt til ét salgssted scannes på et andet? → A: Ja, inden for samme HUB.
  *(Bortfaldet med constitution 2.0.0, da der ikke scannes i fase 1.)*
- Q: Hvordan betaler en gæst uden smartphone eller med død telefon? → A: Gæsten henvises til
  den eksisterende kasse som i dag. Det giver ingen ny opgave for kokkene.

### Session 2026-12-07

- Constitution 2.0.0 (forslag) tager automatisk QR-kontrol ud af prototypen. Specens user stories
  om scanning (tidligere US2 og US3) og kravene til QR-kode, scanner og ukontrollerede
  udleveringer er fjernet. De erstattes af en digital betalingsskærm (US2, FR-013–FR-018).
  Gatewayen er nu Nets testmiljø.

### Session 2026-12-11 (feedback fra Martine på PoC'en)

- Q: Hvor længe gælder billetten? → A: Hele dagen. Det er fint, at en medarbejder går op og får
  frokost to gange samme dag med den samme billet.
- Q: Skal der være interne og eksterne brugere med hver sit login eller et gæstelogin? → A: Nej,
  det droppes helt. En intern bruger inviterer typisk den eksterne gæst, så medarbejderen tilføjer
  gæsten som tilkøb, når de selv bestiller frokost. Gæsten koster 60,95 kr.
- Q: Nedtælling på betalingsskærmen? → A: Droppes. Betalingsskærmen viser dagens klokkeslæt og
  dagens visuelle udtryk, men ingen nedtælling.
- Q: Menu? → A: Tilføj ugens menukort, fx via et API, der henter menuen hver søndag.
- Konsekvens: gæstetype på brugeren, mailbekræftelse af lejermail og admins bekræftelse af
  gæstetyper er fjernet (tidligere FR-003, FR-022, SC-008). Kun mails på et lejerdomæne kan oprette
  en profil; mailen verificeres ikke i prototypen (kendt begrænsning, kan tilføjes som
  aktiveringsmail senere).

---

## Sporbarhed (kort oversigt)

| Problem fra analysen | Kilde | Løses af | Grad |
| --- | --- | --- | --- |
| Det er nemt at lade være at betale | INT, PF | US1, US2, FR-005–FR-016 | Delvist: betaling bliver nem, men der er ingen fast kontrol |
| Ingen fast kontrol, kun stikprøver | INT, BPMN, GAP G1 | – | Udskudt til senere udvidelse (QR-scanning) |
| Kokketid til kontrol er for dyr | INT, BPMN, GAP G2 | FR-017, FR-032, SC-004 | Ja |
| Papirbillet er det eneste bevis | BPMN, GAP G3 | FR-007, FR-013–FR-016 | Ja |
| Ubetalte måltider ses ikke i kassedata | BPMN, GAP G4 | US5, FR-024–FR-029 | Delvist: kræver optælling ved pilot |
| Kø og travlhed i spidsen | KD, GAP G5 | FR-006, FR-020 | Ja |
| Køb skal kunne fordeles på medarbejdere og gæster | PF, INT, FB | US3, FR-003, FR-024 | Ja: gæster registreres som tilkøb på medarbejderens køb |
| Gæster skal ikke have eget login | FB | US3, FR-001, FR-003 | Ja |
| Ugens menu skal kunne ses i appen | FB | US6, FR-033–FR-035 | Ja (testkilde; rigtigt API kobles på via adapter) |
| Ingen samlet styring på tværs af HUB'er | GAP G6 | US4, US5, FR-021, FR-027 | Ja |
