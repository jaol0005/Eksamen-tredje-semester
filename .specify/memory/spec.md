# Feature Specification: Fase 1 – Frokostbetaling med digital betalingsbekræftelse

**Feature Branch**: `001-frokostbetaling`
**Created**: 2026-12-04
**Updated**: 2026-12-08 (afstemt med Constitution 2.1.0, lokalt godkendt som arbejdsgrundlag)
**Status**: Draft
**Constitution**: v2.1.0 (lokalt godkendt som arbejdsgrundlag for den selvstændige implementering på `jazmin-implementation`; ikke en gruppe-godkendelse. Gruppens senest vedtagne version er 1.0.0.)
**Input**: Oprindelig featurebeskrivelse ajourført 2026-12-08: Gæsten opretter en profil,
vælger en standard-HUB og betaler direkte for sit måltid. Fase 1 understøtter testkort i
Nets/Nexi testmiljø og en tydeligt adskilt FakePaymentGateway til tests/offline demo. Apple Pay
og MobilePay er mulige senere metoder, når udbyder og aftaler tillader det. Appen har ingen saldo
eller wallet. Efter backendens verificering viser appen et digitalt betalingsbevis. Admin
vedligeholder stamdata og bekræfter gæstetyper. Data kan bruges i Tableau og sammenlignes med
historiske kassedata. Webversionen fungerer som PWA, og arkitekturen er forberedt til native iOS
og Android uden offentliggørelse i appbutikkerne.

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
| **C1–C13** | Principperne i Constitution 2.1.0, lokalt godkendt for den selvstændige implementering |

Tal fra interviewet er **Madkastellets estimater** (C5).

---

## Hvad fase 1 løser, og hvad den ikke løser

Fase 1 giver gæsten en nem digital betaling og et synligt, digitalt betalingsbevis, der erstatter
papirbilletten. Betalingsbeviset viderefører det eksisterende designsystem og layout og viser beløb,
dato, HUB, salgssted og et serverberegnet visuelt udtryk, der skifter fra dag til dag. Temaringe
roterer, symbolet pulserer, en farvebjælke bevæger sig, og skærmen reagerer tydeligt på berøring.
Animationerne følger reduced-motion-indstillingen og blinker ikke. Bevægelse gør statiske
screenshots lettere at opdage, men beskytter ikke mod skærmoptagelse eller anden kopiering (C3).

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
> har verificeret den hos betalingsgatewayen, og en betalingsskærm, gæsten kan vise ved buffeten. Hver historie
> kan stadig testes for sig.

### User Story 1 – Gæsten betaler for sin frokost via betalingsgatewayen (Priority: P1)

En gæst åbner appen på web/PWA eller en forberedt mobilapp, vælger frokost på sit salgssted og
betaler med testkort i Nets/Nexi testmiljø. Appen viser først frokosten som betalt, når backenden
har verificeret betalingen hos Nets. FakePaymentGateway kan bruges til tests og offline demo som
en tydeligt markeret simulering. Apple Pay og MobilePay er mulige senere metoder, hvis udbyderen
og virksomhedens aftaler tillader det. Der er ingen saldo at tanke op.

**Kilder:** PF ("nemt for gæsterne at betale"), INT (ubetalt, fordi det er nemt at lade være),
BPMN (*Modtag betaling*), GAP G3, G5, C2, C4, C7, C12.

**Why this priority**: Uden en verificeret digital betaling er der ikke noget at vise ved
buffeten. Betalingen er grundlaget for resten af fase 1.

**Independent Test**: Log ind som testgæst, gennemfør og dokumentér en testkortbetaling i
Nets/Nexi testmiljø, og se at appen først viser betalingen som bekræftet efter backendens
verificering. Afprøv også afvisning, annullering, afventende status og FakePaymentGateway i
offline tilstand; kontrollér at en simulering ikke forveksles med en Nets-testbetaling.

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
6. **Given** gæsten gennemfører en testkortbetaling i Nets/Nexi testmiljø, **When** Nets godkender
   betalingen og backenden verificerer den, **Then** vises betalingen som "Testbetaling".
7. **Given** gæsten bruger FakePaymentGateway i offline demo, **When** simuleringen godkendes,
   **Then** vises betalingen som "Simuleret betaling" og registreres ikke som en Nets-betaling.
8. **Given** betalingen er afventende, afvist eller annulleret, **When** gæsten vender tilbage til
   appen, **Then** vises ingen betalingsbekræftelse, og status svarer til backendens verificerede
   status.

---

### User Story 2 – Gæsten viser sin betalingsskærm ved buffeten (Priority: P1)

Efter en bekræftet betaling åbner gæsten en tydelig, interaktiv betalingsskærm på web/PWA eller
mobilappen og viser den ved buffeten. Skærmen viser betalingens korrekte status ("Testbetaling"
eller "Simuleret betaling"), dato, salgssted og dagens visuelle udtryk.
Kokkene har intet obligatorisk trin; de kan se skærmen, men skal ikke godkende noget.

**Kilder:** PF ("svært at lade være", "uden ekstra personale"), INT (ingen fast kontrol,
stikprøver, kokketid er for dyr), BPMN (*Udskriv papirbillet*, *Kontrollér billetboks ved
stikprøve*), GAP G2, G3, C3, C4, C12.

**Why this priority**: Betalingsskærmen er det synlige bevis, der erstatter papirbilletten, og
det, gruppen demonstrerer på en iPhone.

**Independent Test**: Efter en godkendt Nets-testbetaling åbnes betalingsskærmen på web/PWA; dato,
salgssted, "Testbetaling" og dagens visuelle udtryk tjekkes. FakePaymentGateway-visningen
kontrolleres separat for mærket "Simuleret betaling". Den næste dag (eller med en testdato)
tjekkes, at udtrykket er et andet.

**Acceptance Scenarios**:

1. **Given** en gæst med en bekræftet betaling fra i dag, **When** gæsten åbner betalingsskærmen,
   **Then** viser den korrekt betalingstype ("Testbetaling" eller "Simuleret betaling"), dato,
   salgssted og dagens visuelle udtryk tydeligt og på afstand.
2. **Given** betalingsskærmen er åben, **When** gæsten rører ved den, **Then** reagerer den
   synligt (den er interaktiv), så den kan skelnes fra et stillestående skærmbillede.
3. **Given** to forskellige dage, **When** betalingsskærmen åbnes, **Then** er det visuelle
   udtryk forskelligt.
4. **Given** en gæst har betalt, men lukker appen, **When** gæsten åbner appen igen samme dag,
   **Then** kan gæsten finde sin betalte frokost og åbne betalingsskærmen igen.
5. **Given** en betaling fra en tidligere dag, **When** gæsten ser sine køb, **Then** vises købet
   i historikken, men betalingsskærmen kan ikke åbnes for den.
6. **Given** en betaling, der ikke er bekræftet, **When** gæsten forsøger at åbne
   betalingsskærmen, **Then** vises den ikke.

---

### User Story 3 – Profil, standard-HUB og den rigtige pris (Priority: P2)

En gæst opretter en profil, vælger sin standard-HUB og kan angive at være intern (medarbejder hos
en lejer). Gæsten betaler den eksterne pris, indtil gæstetypen er bekræftet. Gæsten kan aldrig
selv vælge gæstetype eller pris ved et køb.

**Kilder:** PF ("køb fordelt på medarbejdere og gæster"), INT (ønske om opdeling på medarbejder
og gæst), KD (intern frokost 30,95 kr., gæst 61,90 kr.), C5, C7.

**Why this priority**: Prisforskellen er et nyt sted at snyde, hvis gæstetypen ikke er bekræftet,
og opdelingen på gæstetype er det datagrundlag, ledelsen efterspørger.

**Independent Test**: Opret en ny gæst, der angiver at være intern; se ekstern pris; bekræft
gæstetypen; se intern pris; forsøg at sende en anden pris eller gæstetype fra klienten og se, at
det ikke ændrer prisen.

**Acceptance Scenarios**:

1. **Given** en ny bruger, **When** brugeren opretter en profil og vælger en standard-HUB,
   **Then** er gæsten ekstern, og standard-HUB'en er forvalgt ved næste køb.
2. **Given** en gæst, der har angivet at være intern, men ikke er bekræftet, **When** gæsten
   køber frokost, **Then** beregnes den eksterne pris.
3. **Given** en gæst verificerer en mailadresse fra en lejer, eller admin bekræfter gæstetypen,
   **When** gæsten køber frokost, **Then** beregnes den interne pris.
4. **Given** en gæst sender en pris eller gæstetype med sit køb, **When** serveren modtager
   købet, **Then** afvises det med 400, og prisen følger altid den bekræftede gæstetype.
5. **Given** en gæst skifter standard-HUB, **When** gæsten køber næste gang, **Then** er den nye
   HUB forvalgt, og gæsten kan vælge salgssted inden for HUB'en.
6. **Given** en gæst logger ind eller ud på en understøttet platform, **When** sessionen afsluttes
   eller udløber, **Then** kræver adgang til beskyttede funktioner gyldig autentificering, og
   følsomme loginoplysninger eller tokens vises ikke i brugerfladen eller betalingsreturadressen.

---

### User Story 4 – Admin vedligeholder stamdata og bekræfter gæstetyper (Priority: P3)

Admin vedligeholder HUB'er, salgssteder, produkter og priser og bekræfter gæstetyper. Admin har
ingen rapporter eller dashboards i appen.

**Kilder:** GAP G6 (ingen samlet styring på tværs af HUB'er), C7, constitution "Afgrænsning".

**Why this priority**: Systemet kan køre på testdata fra opstarten (C10), men Madkastellet skal
selv kunne ændre priser og salgssteder uden en udvikler.

**Independent Test**: Log ind som admin, ret prisen på frokost for eksterne gæster, og se at det
næste køb bruger den nye pris, mens tidligere betalinger beholder deres beløb.

**Acceptance Scenarios**:

1. **Given** en admin, **When** admin opretter eller ændrer en HUB, et salgssted, et produkt
   eller en pris, **Then** bruges ændringen ved næste køb, og tidligere betalinger er uændrede.
2. **Given** en gæst, der har angivet at være intern, **When** admin bekræfter gæstetypen,
   **Then** får gæsten den interne pris ved næste køb.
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

### User Story 6 – Gæsten bruger frokostbetaling på understøttede platforme (Priority: P1)

Gæsten skal kunne bruge frokostbetaling i webversionen som PWA, der kan åbnes uden appbutik.
De samme centrale betalings- og loginforløb skal være forberedt til native iOS- og Android-apps.
Efter betaling vender gæsten sikkert tilbage til den platform, betalingen blev startet fra; kun
en verificeret betaling giver betalingsbekræftelse.

**Kilder:** PF (nemt digitalt gæsteflow), C2 (verificeret betaling), C7 (sikkerhed) og C12.

**Why this priority**: Web/PWA er eksamens- og virksomhedsdemoen, mens platformskravene gør det
muligt at fortsætte med native apps senere uden at ændre fælles forretningsregler.

**Independent Test**: Start fra web/PWA, gennemfør Nets-testkortflowet, vend tilbage og verificér
at kun backendens status giver bekræftelse. Kør de samme retur- og loginchecks på iOS og Android
test builds uden at offentliggøre dem i appbutikkerne.

**Acceptance Scenarios**:

1. **Given** gæsten åbner den installerede webversion direkte i en browser, **When** gæsten logger
   ind og betaler, **Then** betalingsflowet virker som PWA uden installation fra en appbutik.
2. **Given** gæsten gennemfører en testbetaling fra web, iOS eller Android, **When** Nets vender
   gæsten tilbage, **Then** vender gæsten tilbage til den påbegyndte appoplevelse, og
   betalingsbekræftelse vises kun efter backendens verificering.
3. **Given** Nets afviser eller annullerer betalingen, eller status stadig afventer, **When**
   gæsten vender tilbage på en af platformene, **Then** vises ingen betalingsbekræftelse, og
   gæsten ser den korrekte status.
4. **Given** en gæst logger ud eller sessionen udløber på web, iOS eller Android, **When** gæsten
   åbner en beskyttet funktion, **Then** kræves gyldig autentificering, og loginoplysninger eller
   tokens fremgår ikke af brugerfladen eller betalingsreturadressen.
5. **Given** PWA-demoen afvikles med Docker Compose, **When** demoen startes efter README,
   **Then** kan gæsten gennemføre betaling og betalingsretur i browseren uden at installere en
   mobilapp.

---

### Edge Cases

- **Gentagen bekræftelse fra Nets**: giver præcis én gemt betalingsbekræftelse (C2).
- **Samtidige bekræftelser af samme betaling**: giver præcis én gemt betalingsbekræftelse (C2,
  C11).
- **Nets eller databasen svarer ikke**: betalingen står som "afventer", der vises ingen
  bekræftelse, og der opstår ingen ugyldig betaling. Gæsten trækkes ikke to gange, hvis gæsten
  prøver igen (C2, C10).
- **Receipt-endpointet afviser, betalingen er udløbet, eller serveren ikke kan nås**: appen viser
  ingen gyldig betalingsbekræftelse; gæsten får en status/fejlbesked og kan prøve igen, når
  forbindelsen er tilbage (C2, C3, C7).
- **Gæsten vender tilbage efter betaling, men gatewayens status mangler eller er ugyldig**:
  appen viser ingen bekræftelse og viser afventende status, indtil backendens verificering er
  gennemført (C2, C12).
- **Gæsten annullerer eller afviser betalingen i Nets-vinduet**: retur til appen afslutter ikke
  betalingen og viser ingen betalingsbekræftelse (C2, C12).
- **FakePaymentGateway bruges offline**: betalingen vises som simuleret og kan ikke forveksles med
  en Nets-testkortbetaling (C2, C7, C11).
- **En returadresse indeholder en påstået betalingsstatus eller gæsten vender tilbage efter
  logout/session-udløb**: adressen giver ikke betalingsbekræftelse eller adgang uden gyldig
  backendverificering og autentificering (C7, C12).
- **Gæsten tager et skærmbillede af betalingsskærmen og deler det**: dato og dagens visuelle
  udtryk gør skærmbilleder fra tidligere dage lette at genkende, og et stillestående billede
  reagerer ikke på berøring. Et skærmbillede fra samme dag kan stadig bruges; det er en kendt
  begrænsning i fase 1 (C3).
- **Betalt frokost, der ikke bliver hentet**: betalingsskærmen kan åbnes resten af betalingsdagen
  (dansk tid); derefter bortfalder frokosten uden refusion (Clarifications 2026-12-04).
- **Gæsten betaler til ét salgssted og spiser på et andet**: skærmen viser salgsstedet, men fase 1
  kontrollerer det ikke. En kontrol hører til den senere udvidelse.
- **Skift mellem sommer- og vintertid (25. oktober 2026)**: kl. 11.30 dansk tid gemmes som
  09.30 UTC før og 10.30 UTC efter skiftet og vises som kl. 11.30 begge gange (C5).
- **Gæst angiver at være intern uden bekræftelse**: ekstern pris (C7).
- **Admin ændrer prisen midt i frokosten**: allerede betalte frokoster beholder deres beløb.
- **Gæst uden smartphone eller med død telefon**: betaler ved den eksisterende kasse som i dag
  (Clarifications 2026-12-04).

---

## Requirements *(mandatory)*

### Functional Requirements

#### Profil og gæstetype

- **FR-001**: Systemet SKAL lade en gæst oprette en profil og logge ind. *Kilde: PF, C7.*
- **FR-002**: Gæsten SKAL kunne vælge og ændre en standard-HUB (HUB1, HUB2 eller HUB3), som er
  forvalgt ved køb. Gæsten SKAL kunne vælge salgssted inden for HUB'en (HUB1: Kantinen, Kayīs,
  Madboderne). *Kilde: KD (3 HUB'er, 5 salgssteder), C9.*
- **FR-003**: Registrering kræver navn, én e-mail, adgangskode og foretrukken HUB. Backend
  slår e-maildomænet op blandt aktive lejere. Godkendt domæne udløser et 24 timers engangslink
  og status afventer; ukendt domæne giver ekstern gæst. Alle har ekstern pris indtil mail eller
  admin har bekræftet. Profilen viser status og giver mulighed for at tilføje en arbejdsmail
  og gensende med begrænsning; linket virker på tværs af enheder. *Kilde: C7, brugerafklaring.*
- **FR-004**: Gæstetypen og prisen MÅ IKKE kunne vælges eller sendes med ved et køb; prisen SKAL
  beregnes af serveren ud fra den bekræftede gæstetype. *Kilde: C5, C7.*

#### Betaling

- **FR-005**: Gæsten SKAL kunne betale for én frokost direkte med testkort gennem Nets/Nexi
  testmiljø. Systemet MÅ IKKE have saldo eller wallet. Apple Pay og MobilePay er mulige senere
  betalingsmetoder, når udbyderen og virksomhedens aftaler tillader dem. *Kilde: PF, INT, BPMN
  (Modtag betaling), C2, C7, C12.*
- **FR-006**: Betalingsskærmen SKAL kunne nås på **højst 3 trin** fra åbning af appen for en
  logget ind gæst med standard-HUB: (1) vælg frokost, (2) vælg tilgængelig betalingsmetode og tryk
  "Betal", (3) gennemfør godkendelsen i betalingsvinduet. Betalingsskærmen vises derefter
  automatisk efter backendverificering. Første gang kortdata skal tastes ind, tæller indtastningen
  hos Nets som en del af trin 3. Apple Pay og MobilePay tæller kun som tilgængelige metoder, når
  de er aktiveret af udbyderen og virksomhedens aftaler. *Kilde: PF ("nemt at betale"), GAP G5,
  C4, C12.*
- **FR-007**: Backenden SKAL verificere betalingens status hos den valgte betalingsgateway og
  knytte bekræftelsen til den rigtige transaktion, før appen viser frokosten som betalt. I den
  reelle integration bruges Nets/Nexi testmiljø; en klientbesked er ikke tilstrækkelig. *Kilde:
  C2.*
- **FR-008**: En afvist, afventende eller annulleret betaling MÅ IKKE vise en bekræftelse eller
  åbne betalingsskærmen. *Kilde: C2.*
- **FR-009**: Gentagne eller samtidige bekræftelser af samme betaling SKAL føre til præcis én gemt
  betalingsbekræftelse. *Kilde: C2, C11.*
- **FR-010**: Nets/Nexi-testkortbetalinger SKAL vises tydeligt som "Testbetaling". Betalinger
  gennem FakePaymentGateway SKAL vises som "Simuleret betaling" og MÅ IKKE forveksles med
  Nets-testbetalinger. Alle betalingsforløb i eksamensprojektet SKAL være uden rigtige penge.
  Vores server MÅ IKKE håndtere kortdata, kun nødvendige tokens og betalingsstatus fra gatewayen.
  *Kilde: C2, C7, C11.*
- **FR-011**: API'et SKAL have timeouts mod Nets og databasen, så et manglende svar aldrig giver en
  ugyldig betaling. Kritiske fejl SKAL logges med tidspunkt og en reference til transaktionen
  uden følsomme oplysninger. *Kilde: C7, C10.*
- **FR-012**: Planen SKAL angive testkortforløbet i Nets/Nexi testmiljø, FakePaymentGateway til
  automatiske tests og offline demo samt hvad der eventuelt simuleres eller udskydes for Apple Pay
  og MobilePay. En simulation SKAL være mærket som simulation. *Kilde: C7, C11, C12.*

#### Digital betalingsbekræftelse

- **FR-013**: Efter en serververificeret betaling SKAL gæsten kunne åbne den eksisterende tydelige,
  interaktive betalingsskærm på web/PWA, iOS og Android. Den SKAL vise "Velbekomme", korrekt
  gatewaymærkning ("Testbetaling" eller "Simuleret betaling"), betalt beløb, dato, HUB, salgssted,
  en nedtælling og serverens daglige farvetema/symbol, og kunne læses på afstand. Afvist,
  afventende, annulleret eller udløbet betaling MÅ IKKE vise en gyldig bekræftelse; manglende
  serverforbindelse SKAL give fejl/ventestatus uden kvittering. *Kilde: BPMN (Udskriv papirbillet),
  GAP G3, C2, C3, C4, C12.*
- **FR-014**: Betalingsskærmens serverberegnede farvetema og symbol BØR skifte fra dag til dag, så
  ældre skærmbilleder er lettere at genkende. Kontinuerlig bevægelse gør statiske screenshots
  lettere at opdage, men garanterer ikke beskyttelse mod skærmoptagelse eller kopiering. *Kilde: C3.*
- **FR-015**: Temaringe, centralt symbol og farvebjælke SKAL kunne animeres kontinuerligt, og skærmen
  SKAL give en tydelig animation ved berøring. Animationer SKAL følge reduced-motion-indstillingen
  og MÅ IKKE blinke. Bevægelse SKAL kunne starte automatisk og ved interaktion, hvor reduced motion
  ikke er slået til. *Kilde: C3 ("interaktiv betalingsskærm"), tilgængelighed.*
- **FR-016**: En visuel billet gælder 10 minutter fra backendens verificering. Serveren styrer
  udløb; genindlæsning eller nyt login nulstiller ikke tiden. Efter udløb vises "Billet udløbet",
  mens betalingen bevares i historikken. Ti minutter er en designantagelse, der skal afklares
  med virksomheden; udløb dokumenterer ikke fysisk afhentning. Animation og nedtælling gør
  statiske billeder lettere at opdage, men forhindrer ikke skærmoptagelse eller anden kopiering.
- **FR-017**: Frokostflowet MÅ IKKE forudsætte scanning eller et særskilt godkendelsestrin for
  kokkene. Appen registrerer betalingens status, men ikke den fysiske udlevering. *Kilde: INT
  (kokketid er for dyr), GAP G2, C3.*
- **FR-018**: Demoen SKAL vise, hvordan gæsten kan fremvise betalingsskærmen ved buffeten fra
  webversionen som PWA i en browser på iPhone. PWA-demoen SKAL kunne startes med Docker Compose
  uden installation fra en appbutik. *Kilde: C3, C10, C12, constitution "Afgrænsning".*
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
  priser pr. gæstetype. En prisændring MÅ IKKE ændre beløbet på allerede gennemførte betalinger.
  *Kilde: GAP G6, KD (Prisoversigt), C7.*
- **FR-022**: Admin SKAL kunne bekræfte eller fjerne en gæsts interne gæstetype. *Kilde: C7.*
- **FR-023**: Appen MÅ IKKE indeholde rapporter eller dashboards; rapportering sker kun i Tableau.
  *Kilde: constitution "Afgrænsning".*

#### Data, import og Tableau

- **FR-024**: Systemet SKAL registrere betalinger med HUB, salgssted, gæstetype, betalingsmetode,
  betalingsgateway/-miljø, beløb, tidspunkt, kilde og Testbetaling i særskilte felter. Nets/Nexi
  testbetalinger og simulerede betalinger SKAL kunne skelnes. Ukendte oplysninger i importerede
  data registreres som "Ukendt". *Kilde: PF, INT, C5, C7.*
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
- **FR-033**: Gæsten SKAL kunne bruge fase 1 gennem webversionen som PWA. Løsningen SKAL være
  forberedt til native iOS- og Android-builds, men offentliggørelse i Apple App Store eller Google
  Play er ikke påkrævet. *Kilde: C10, C12.*
- **FR-034**: Login og autentificering SKAL fungere sikkert på web/PWA og være forberedt til native
  iOS og Android. Beskyttede funktioner SKAL kræve gyldig session; logout eller udløbet session MÅ
  IKKE give adgang, og loginoplysninger eller tokens MÅ IKKE eksponeres i brugerflade,
  betalingsreturadresse eller logs. *Kilde: C7, C12.*
- **FR-034a**: Login begrænses til fem forsøg pr. klient pr. 15 minutter; registrering og
  bekræftelseslink har særskilte begrænsninger. Demokonti kan kun logge ind lokalt. Offentlig
  tunnel skal bruge den særskilte tunnelport og en valideret Cloudflare-klientadresse.
- **FR-035**: Efter betaling SKAL gæsten kunne vende sikkert tilbage til den platform, hvor
  betalingen blev startet. Retur fra Nets/Nexi MÅ IKKE i sig selv bekræfte betaling; kun
  backendens verificerede status MÅ åbne betalingsskærmen. Kravet gælder web/PWA samt native iOS
  og Android-forløb. *Kilde: C2, C12.*
- **FR-036**: Apple Pay og MobilePay SKAL kunne tilføjes, når betalingsudbyderen understøtter og
  aktiverer dem, og virksomhedens aftaler tillader det. Hvis de simuleres før aktivering, SKAL
  brugerflade og registrering tydeligt vise, at betalingen er simuleret. *Kilde: C7, C12.*
- **FR-037**: Platformenes miljøkonfiguration SKAL sikre, at gæsten bruger den tilsigtede API-
  adresse for det valgte miljø, og at fælles betalings- og prisregler gælder ens på web, iOS og
  Android. Konkrete konfigurationsvalg fastlægges i Plan. *Kilde: C8, C10, C12.*
- **FR-038**: Nets/Nexi API-nøgler SKAL håndteres sikkert og MÅ IKKE eksponeres i kildekode,
  git, klienten eller logs. Konkrete opbevaringsvalg fastlægges i Plan. *Kilde: C7, C12.*

### Key Entities *(include if feature involves data)*

- **Bruger**: en person med login og én rolle (Gæst, Personale, Admin). En gæst har standard-HUB,
  angivet gæstetype og bekræftet gæstetype (intern/ekstern) med bekræftelsesmåde.
- **Lejer**: en virksomhed i HUB'erne, hvis medarbejdere er interne gæster; har de maildomæner,
  en verificeret mail kan bekræftes ud fra.
- **HUB**: HUB1, HUB2, HUB3. Har et eller flere salgssteder.
- **Salgssted**: Kantinen, Kayīs, Madboderne (HUB1) og Kantinen (HUB2, HUB3). Selvstændig entitet.
- **Produkt**: fx Frokost. **Pris**: beløb i øre pr. produkt og gæstetype, med gyldighedsperiode.
- **Betaling**: én frokost betalt af én gæst; bruger, HUB, salgssted, gæstetype, betalingsmetode,
  beløb i øre, status (afventer, bekræftet eller ikke gennemført med årsagen afvist, annulleret eller udløbet), Nets' reference, tidspunkt,
  gateway/miljø (Nets/Nexi test eller simuleret), kilde = App, Testbetaling = Ja.
- **Betalingsbekræftelse**: den verificerede bekræftelse fra den valgte gateway; højst én pr.
  betaling. FakePaymentGateway-status er mærket simuleret og kan ikke forveksles med Nets-status.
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
  den relevante gateway, og 0 betalinger får mere end én gemt betalingsbekræftelse i automatiske
  tests (godkendt, afvist, annulleret, afventende, manglende svar, gentagne og samtidige
  bekræftelser). *Kilde: C2, C11.*
- **SC-004**: Køkkenpersonalet har intet obligatorisk kontroltrin, og ingen ny opgave er tilføjet i
  forhold til BPMN as-is. *Kilde: INT, BPMN, GAP G2, C3.*
- **SC-005**: Betalingsskærmen er demonstreret på en iPhone efter en godkendt testbetaling i Nets
  testmiljø med dato, salgssted, "Testbetaling" og dagens visuelle udtryk. *Kilde: C3, C11.*
- **SC-006**: 100 % af betalinger fra appen har HUB, salgssted, gæstetype, betalingsmetode,
  gateway/miljø, beløb, tidspunkt, Kilde = App og Testbetaling = Ja. *Kilde: C5, C7.*
- **SC-007**: De importerede septemberdata afstemmer med kassedataene: 25.458 frokoster og
  813.675,50 kr. inkl. moms, og dashboardets visning d viser 12 kvarterer pr. HUB. *Kilde: KD, C6.*
- **SC-008**: En gæst, der ikke er bekræftet intern, betaler i 100 % af testene den eksterne pris.
  *Kilde: C7.*
- **SC-009**: Ved en senere pilot kan betalingsgraden måles som betalte frokoster fra appen i
  forhold til en særskilt optælling af udleverede frokoster; gap-analysens forslag til mål er
  under 2 % ubetalte (mod 5–10 % i dag, Madkastellets estimat). *Kilde: GAP G1 (KPI), C6. Målet
  skal aftales med Madkastellet.*
- **SC-010**: 100 % af de afprøvede succesfulde Nets-betalinger på web/PWA, iOS og Android vender
  gæsten tilbage til appoplevelsen, og betalingsskærmen vises først efter backendverificering.
  *Kilde: C2, C12.*
- **SC-011**: I 100 % af testene håndteres godkendt, afvist, annulleret og afventende status korrekt
  på web/PWA og i de native iOS- og Android-testforløb; afviste, annullerede og afventende
  betalinger viser ingen betalingsbekræftelse. *Kilde: C2, C11, C12.*
- **SC-012**: 100 % af Nets/Nexi testkortbetalinger vises som "Testbetaling", og 100 % af
  FakePaymentGateway-betalinger vises som "Simuleret betaling"; de to typer kan ikke forveksles
  i brugerflade eller registrering. *Kilde: C2, C7, C11.*
- **SC-013**: PWA-demoen startes med Docker Compose og kan gennemføre login, testbetaling og sikker
  tilbagevenden i browseren uden installation fra Apple App Store eller Google Play. *Kilde:
  C10, C12.*
- **SC-014**: Eksamensprojektet gennemfører 0 betalinger med rigtige penge og offentliggør 0 apps
  i Apple App Store eller Google Play. *Kilde: C7, C12.*
- **SC-015**: En sikkerhedsgennemgang finder 0 Nets/Nexi API-nøgler i klienten, kildekoden,
  versionshistorikken eller logs. *Kilde: C7.*

---

## Assumptions

- Prisen er fast pr. frokost og afhænger kun af gæstetype (intern 30,95 kr., ekstern 61,90 kr.
  inkl. moms ifølge Prisoversigt.xlsx); der vejes eller tælles ikke.
- Én betaling dækker én frokost til den gæst, der har betalt.
- Nets/Nexi testmiljø kan bruges til testkortbetaling. Apple Pay og MobilePay er ikke forudsat
  aktiveret; understøttelse, aftaler og mulig simulation afklares i Plan (FR-012, FR-036).
- Native iOS- og Android-forløb kan afprøves som builds uden offentliggørelse i appbutikkerne.
- Bekræftelse af intern gæstetype via mail kræver, at admin har registreret lejernes maildomæner
  som stamdata; ellers bekræfter admin manuelt.
- Testdata ved opstart dækker HUB1–3, alle salgssteder, produkter med priser og testbrugere for
  hver rolle og gæstetype (C10).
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
- Rigtige betalinger; kun Nets/Nexi testkort og tydeligt mærkede FakePaymentGateway-simulationer
  er tilladt.
- Offentliggørelse i Apple App Store og Google Play; native build-forberedelse og afprøvning er
  fortsat omfattet.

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

### Session 2026-12-08

- Constitutionens versionsforslag 2.1.0 tilføjer multiplatformkrav og præciserer Nets/Nexi-
  testkort, FakePaymentGateway og adskillelse mellem testbetaling og simulation. Denne spec
  bevarer FR-001–FR-032 og SC-001–SC-009 og tilføjer FR-033–FR-038 og SC-010–SC-015.
- iOS og Android er omfattet som native-forberedte testforløb; offentliggørelse og rigtige
  betalinger er fortsat uden for scope. Apple Pay og MobilePay afventer udbyderaktivering og
  virksomhedens aftaler.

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
| Køb skal kunne fordeles på medarbejdere og gæster | PF, INT | US3, FR-003, FR-024 | Ja |
| Ingen samlet styring på tværs af HUB'er | GAP G6 | US4, US5, FR-021, FR-022, FR-027 | Ja |
| Betaling på web/PWA og native-klargjorte mobilplatforme | C12 | US6, FR-033–FR-038, SC-010–SC-015 | Ja; native offentliggørelse er udskudt |

## Virksomhedsafklaringer og lokal checkout, 10. december 2026

Interne gæster er ansatte hos lejervirksomheder; virksomheden kan ikke dele medarbejdermailadresser, og demonstration bruger fiktive personer og domæner. Eksterne gæster er normalt sammen med en intern gæst, og få bruger selv appen. Om interne gæster må betale for eksterne er uafklaret og indgår ikke som implementeret krav. Logo afventes fra marketing. Takeaway er dagens ret, som tilberedes og afhentes i kantinen i den valgte HUB; fase 2-planen beskriver dette. Lokal fase 1-demo bruger Nets Embedded Checkout på localhost med serververificering; HTTPS-webhook er valgfrit. Tidligere krav om obligatorisk hostet checkout/tunnel erstattes af denne afklaring.

## Opdatering 10. december 2026: mobil og bekræftelse

Appen prioriterer mobilvisning og har navigationen Hjem, Frokost, Takeaway (ikke implementeret) og Profil. Nets Sandbox-betaling på localhost er manuelt gennemført ifølge brugeren; oplysninger om testkort og nøgler registreres ikke. Fiktive lejere og domæner erstatter ikke de faktiske godkendte lejerdata, som kræves til drift.

## Virksomhedsfeedback 10. december 2026 – frokost

Martine ønsker, at verificerede interne medarbejdere kan købe frokost til deres eksterne gæster i én betaling, også uden egen frokost. Eksterne gæster kan fortsat købe selv. Virksomheden ønsker adgang til sine eksisterende menulinks og en billet, som gælder til frokostserveringens lukketid; den tidligere antagelse om ti minutter gælder ikke nye køb. Foreløbigt lukker HUB1 kl. 13.30 og HUB2/HUB3 kl. 14.00; særskilte tider for Kayīs og Madboderne skal bekræftes. Historiske billetter beholder deres oprindelige udløb. En betalt billet dokumenterer ikke afhentning.

Designvalg: højst 20 eksterne ledsagere pr. bestilling, grøn/beige visuel identitet, levende berøringsfølsom baggrund og et dagligt farvetema. Bevægelse og farveskift gør statiske screenshots lettere at opdage, men forhindrer ikke skærmoptagelse eller anden kopiering. Ingen menudatabase eller scraping.

## Yderligere virksomhedsfeedback 10. december 2026 – forudbestilling

Martine kræver forudbestilling op til syv kalenderdage frem samt dagens frokost fra kl. 00.00 indtil salgsstedets lukketid. Dagens billet er aktiv straks efter backendens betalingsverificering. Flere valgte frokostdatoer betales samlet; hver betalt dato har en selvstændig billet med serverbestemt gyldighed. Brug samme HUB, salgssted og gæsteantal i en bestilling. Weekender er foreløbigt lukkedage; administrator kan registrere andre lukkedage. Ingen abonnementer eller nye refusionsregler. Dagens tema og levende baggrund anvendes kun på en aktiv billet fra verificering eller frokostdatoens midnat til lukketid. Betalingsdato og frokostdato kan analyseres hver for sig.

Billetaktivering fra lokal midnat er vores fortolkning af ønsket om heldagsgyldighed. Køkkenets åbningstid angiver fortsat serveringens start.
