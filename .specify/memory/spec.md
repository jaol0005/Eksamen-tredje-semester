# Feature Specification: Fase 1 – Betaling og betalingskontrol med QR-scanning

**Feature Branch**: `001-betaling-og-kontrol`
**Created**: 2026-12-04
**Status**: Draft
**Constitution**: v1.0.0 (vedtaget 2026-12-04)
**Input**: User description: "Fase 1: Gæsten opretter en profil, vælger en standard-HUB og betaler direkte for sit måltid med kort, Apple Pay eller MobilePay. Appen har ingen saldo eller wallet. Efter betalingen får gæsten en QR-kode, som scannes på en scannerenhed ved buffetens indgang. Admin vedligeholder kun stamdata og bekræfter gæstetyper. Data skal kunne bruges i Tableau og sammenlignes med de historiske kassedata."

---

## Kildenøgle (constitution princip 1)

Hvert krav i denne spec har en henvisning til den kilde, det løser et problem fra. Krav, der kun
følger af en regel i constitution, henviser til princippet (fx **C3**), men skal stadig løse et
dokumenteret problem.

| Nøgle | Kilde |
|---|---|
| **PF** | Problemformuleringen (constitution, afsnittet "Problemformulering") |
| **INT** | Interview med Martine og Katrine, HUB1, 26/11-2026 |
| **BPMN** | BPMN as-is "Betaling i kantinen", version 2 (`bpmn/bpmn-asis-betaling.png`). Waste-trin: *Modtag betaling* (nødvendig waste), *Udskriv papirbillet*, *Kontrollér billetboks ved stikprøve*, *Henvis gæst til kassen*, *Afstem kassesalg mod optankninger manuelt* |
| **GAP G1–G6** | Gap-analyse "Betalingskontrol i Madkastellet": G1 intet fast kontrolpunkt, G2 kokke kontrollerer manuelt, G3 intet digitalt betalingsbevis, G4 ingen data om bortfald, G5 gæsteflow i spidsen, G6 ingen samlet styring på tværs af HUB'er |
| **KD** | Madkastellets kassedata sep–okt 2026 og `Prisoversigt.xlsx` |
| **C1–C12** | Principperne i constitution v1.0.0 |

Tal fra interviewet er **Madkastellets estimater** (C5).

---

## User Scenarios & Testing *(mandatory)*

> MVP for fase 1 er User Story 1 + 2 tilsammen: en betaling, der giver en QR-kode, og en
> scanning, der kun godkender betalte måltider. Hver historie kan stadig testes for sig.

### User Story 1 – Gæsten betaler for sin frokost og får en QR-kode (Priority: P1)

En gæst åbner appen, vælger frokost på sit salgssted og betaler med kort, Apple Pay eller
MobilePay. Når betalingen er bekræftet, viser appen en QR-kode, som gæsten viser ved buffetens
indgang. Der er ingen saldo at tanke op.

**Kilder:** PF ("nemt for gæsterne at betale"), INT (ubetalt fordi det er nemt at lade være),
BPMN (*Modtag betaling*, *Udskriv papirbillet*), GAP G3, C2, C4.

**Why this priority**: Uden et digitalt betalingsbevis kan betalingen ikke kobles til
udleveringen. Det er selve grundårsagen til de 5–10 % ubetalte frokoster (Madkastellets
estimat).

**Independent Test**: Log ind som testgæst, betal en frokost i gatewayens testmiljø og se, at en
QR-kode vises; afvis og annullér en betaling og se, at der ikke kommer en QR-kode.

**Acceptance Scenarios**:

1. **Given** en logget ind gæst med en standard-HUB, **When** gæsten vælger frokost og gennemfører
   betalingen, og gatewayen bekræfter den over for backenden, **Then** vises en QR-kode med
   teksten "Testbetaling", salgssted, beløb og tidspunkt.
2. **Given** en gæst er i gang med at betale, **When** betalingen afvises eller annulleres,
   **Then** vises ingen QR-kode, og gæsten får en besked om, hvad der gik galt, og hvad gæsten kan
   gøre nu (fx prøve igen eller vælge en anden betalingsmetode).
3. **Given** klienten melder "betaling gennemført", men gatewayen har ikke bekræftet betalingen,
   **When** gæsten venter på QR-koden, **Then** udstedes ingen QR-kode, og appen viser, at
   betalingen afventer bekræftelse.
4. **Given** gatewayen sender den samme bekræftelse flere gange, **When** backenden modtager dem,
   **Then** findes der præcis én betaling og ét udleveringsbevis.
5. **Given** en gæst har betalt, men lukker appen, **When** gæsten åbner appen igen, **Then** kan
   gæsten finde sin betalte, ubrugte frokost og få vist en gyldig QR-kode.

---

### User Story 2 – Scanning ved buffetens indgang viser GRØN eller RØD (Priority: P1)

En tablet eller telefon med appens scannerfunktion står ved buffetens indgang og er logget ind
med en enhedskonto. Gæsten holder sin QR-kode op, og skærmen viser GRØN (godkendt) eller RØD
(afvist) med en kort besked. Ingen skal skrive noget, og kokkene kontrollerer ikke længere
billetboksen.

**Kilder:** PF ("svært at lade være", "uden ekstra personale"), INT (ingen fast kontrol,
stikprøver, kokketid er for dyr), BPMN (*Kontrollér billetboks ved stikprøve*, *Henvis gæst til
kassen*, slut-hændelsen *Ubetalt måltid ikke opdaget*), GAP G1, G2, C2, C3, C4.

**Why this priority**: Betalingen lukker kun hullet, hvis udleveringen kræver beviset. Uden
scanningen flyttes problemet bare fra kassen til buffeten.

**Independent Test**: Med en betalt testfrokost scannes koden én gang (GRØN), igen (RØD,
"allerede brugt"), efter udløb (RØD, "udløbet") og som forfalsket kode (RØD, "ugyldig").

**Acceptance Scenarios**:

1. **Given** en gyldig QR-kode til en betalt, ikke udleveret frokost, **When** den scannes,
   **Then** viser scanneren GRØN med en kort besked, og betalingen markeres som udleveret.
2. **Given** en QR-kode til en betaling, der allerede er udleveret, **When** den scannes,
   **Then** viser scanneren RØD med beskeden "Allerede brugt".
3. **Given** gæsten henter en ny QR-kode til en betaling, der allerede er udleveret, **When** den
   nye kode scannes, **Then** viser scanneren RØD, fordi det er betalingen og ikke koden, der er
   udleveret.
4. **Given** en udløbet, forfalsket eller ulæselig QR-kode, **When** den scannes, **Then** viser
   scanneren RØD med beskeden "Udløbet" eller "Ugyldig kode", og forsøget registreres.
5. **Given** to scannere aflæser den samme gyldige kode næsten samtidig, **When** serveren
   behandler begge, **Then** godkendes højst én (GRØN), og den anden afvises (RØD).
6. **Given** en scanner, **When** den aflæser en kode, **Then** er svaret synligt på under
   2 sekunder (p95), også ved det dobbelte af spidsbelastningen.
7. **Given** en bruger, der ikke er logget ind med en enhedskonto til scanning, **When** brugeren
   forsøger at scanne, **Then** afvises forsøget.

---

### User Story 3 – Scanning uden forbindelse viser GUL (Priority: P2)

Hvis scanneren ikke får svar fra serveren inden for timeouten, viser den GUL ("Kan ikke
kontrolleres") og aldrig GRØN. Udleveringen registreres automatisk som ukontrolleret på enheden og
sendes til serveren, når forbindelsen er tilbage, så den tæller med i opgørelsen.

**Kilder:** GAP G5 (hurtig passage, netværksudfald), C3, C4.

**Why this priority**: Et netværksudfald midt i frokosttravlheden må ikke stoppe køen og må ikke
få systemet til at godkende noget, det ikke har kontrolleret.

**Independent Test**: Afbryd scannerens forbindelse, scan en kode, genopret forbindelsen og se,
at der er præcis én ukontrolleret udlevering på serveren, også hvis den sendes flere gange.

**Acceptance Scenarios**:

1. **Given** scanneren ikke får svar inden for timeouten, **When** en kode scannes, **Then** viser
   den GUL med beskeden "Kan ikke kontrolleres – forbindelsen er væk" og registrerer en
   ukontrolleret udlevering lokalt.
2. **Given** ukontrollerede udleveringer ligger på enheden, **When** forbindelsen er tilbage,
   **Then** sendes de automatisk til serveren uden, at nogen skal gøre noget.
3. **Given** den samme ukontrollerede udlevering sendes flere gange, **When** serveren modtager
   den, **Then** tæller den kun én gang.
4. **Given** serveren nåede at godkende scanningen, før scanneren gav op og viste GUL, **When** den
   ukontrollerede udlevering sendes, **Then** tæller udleveringen stadig kun én gang.

---

### User Story 4 – Profil, standard-HUB og den rigtige pris (Priority: P2)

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
4. **Given** en gæst sender en anden pris eller gæstetype med sit køb, **When** serveren beregner
   prisen, **Then** ignoreres de sendte værdier, og prisen følger den bekræftede gæstetype.
5. **Given** en gæst skifter standard-HUB, **When** gæsten køber næste gang, **Then** er den nye
   HUB forvalgt, og gæsten kan vælge salgssted inden for HUB'en.

---

### User Story 5 – Admin vedligeholder stamdata og bekræfter gæstetyper (Priority: P3)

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
   forsøget (forkert rolle).

---

### User Story 6 – Ledelsen får et datagrundlag i Tableau (Priority: P3)

Alle betalinger og scanninger registreres med HUB, salgssted, gæstetype, betalingsmetode, beløb og
tidspunkt og kan trækkes ud til Tableau uden manuel bearbejdning. De historiske kassedata for
september og oktober 2026 importeres, så der kan laves en før/efter-sammenligning.

**Kilder:** PF ("datagrundlag, der viser køb fordelt på medarbejdere og gæster"), INT (succes =
det kan ses i økonomien), BPMN (*Afstem kassesalg mod optankninger manuelt*: ubetalte måltider
efterlader ingen spor), GAP G4, KD, C5, C6.

**Why this priority**: Datagrundlaget viser, om løsningen virker. Det er værdifuldt, men kræver,
at User Story 1 og 2 allerede registrerer data.

**Independent Test**: Gennemfør et par testbetalinger og scanninger, importér en eksportfil fra
kassesystemet, og åbn udtrækket i Tableau: appdata og historiske data kan skelnes, og
septembertallene afstemmer med kassedataene.

**Acceptance Scenarios**:

1. **Given** en betaling eller scanning, **When** den registreres, **Then** har den HUB,
   salgssted, gæstetype, betalingsmetode, beløb, tidspunkt, kilde (App) og Testbetaling (Ja);
   oplysninger, der ikke findes, står som "Ukendt".
2. **Given** kassesystemets eksportfiler for september og oktober 2026, **When** de importeres,
   **Then** har de kilde = Historisk import, og ingen transaktioner fra appen ændres.
3. **Given** de importerede septemberdata, **When** de summeres, **Then** viser de 25.458
   registrerede frokoster og 813.675,50 kr. i frokostomsætning inkl. moms.
4. **Given** den samme fil importeres to gange, **When** importen kører, **Then** opstår der ingen
   dubletter.
5. **Given** Tableau, **When** Tableau henter data, **Then** kan Tableau kun læse og ikke skrive.

---

### Edge Cases

- **Gentagen bekræftelse fra gatewayen**: giver højst én betaling og ét udleveringsbevis (C2).
- **Gatewayen svarer ikke**: betalingen står som "afventer"; der udstedes ingen QR-kode, og
  gæsten trækkes ikke to gange, hvis gæsten prøver igen (C10).
- **Gæsten tager et screenshot af QR-koden og deler den**: koden har kort levetid, og betalingen
  kan kun udleveres én gang (C3).
- **Gæsten henter en ny QR-kode efter udlevering**: RØD, "Allerede brugt" (C3).
- **To samtidige scanninger af samme betaling**: højst én GRØN (C3).
- **QR-koden fotograferes af andre**: koden indeholder ingen personoplysninger (C3).
- **Scanneren mister forbindelsen**: GUL, aldrig GRØN; ukontrolleret udlevering sendes senere og
  tæller én gang (C3).
- **Skift mellem sommer- og vintertid (25. oktober 2026)**: kl. 11.30 dansk tid vises som
  kl. 11.30 før og efter skiftet (C5).
- **Gæst angiver at være intern uden bekræftelse**: ekstern pris (C7).
- **Admin ændrer prisen midt i frokosten**: allerede betalte frokoster beholder deres beløb.
- **Gæst uden smartphone eller med død telefon**: betaler ved den eksisterende kasse som i dag
  (Clarifications 2026-12-04).
- **Betalt frokost, der ikke bliver hentet**: gælder resten af dagens frokostservering og
  bortfalder derefter uden refusion; en scanning dagen efter giver RØD, "Udløbet" (FR-034).
- **Kode betalt i én HUB scannes i en anden**: RØD, "Betalt til [HUB]"; inden for samme HUB
  godkendes den på alle salgssteder (FR-035).

---

## Requirements *(mandatory)*

### Functional Requirements

#### Profil og gæstetype

- **FR-001**: Systemet SKAL lade en gæst oprette en profil og logge ind. *Kilde: PF, C7.*
- **FR-002**: Gæsten SKAL kunne vælge og ændre en standard-HUB (HUB1, HUB2 eller HUB3), som er
  forvalgt ved køb. Gæsten SKAL kunne vælge salgssted inden for HUB'en (HUB1: Kantinen, Kayīs,
  Madboderne). *Kilde: KD (3 HUB'er, 5 salgssteder), C9.*
- **FR-003**: En ny gæst SKAL være ekstern. Gæsten SKAL kunne angive at være intern, men SKAL
  have den eksterne pris, indtil gæstetypen er bekræftet ved en verificeret mailadresse fra en
  lejer eller af admin. *Kilde: INT (opdeling medarbejder/gæst), KD (prisforskel), C7.*
- **FR-004**: Gæstetypen og prisen MÅ IKKE kunne vælges eller sendes med ved et køb; prisen SKAL
  beregnes af serveren ud fra den bekræftede gæstetype. *Kilde: C5, C7.*

#### Betaling

- **FR-005**: Gæsten SKAL kunne betale for én frokost direkte med kort, Apple Pay eller MobilePay.
  Systemet MÅ IKKE have en saldo eller wallet. *Kilde: PF, INT, BPMN (Modtag betaling), C2,
  constitution "Afgrænsning".*
- **FR-006**: En betalt QR-kode SKAL kunne nås på **højst 3 trin** fra åbning af appen for en
  logget ind gæst med standard-HUB og et gemt eller forudfyldt betalingsmiddel:
  (1) vælg frokost, (2) vælg betalingsmetode og tryk "Betal", (3) godkend i
  kort-/Apple Pay-/MobilePay-dialogen. QR-koden vises derefter automatisk. Første gang kortdata
  skal tastes ind, tæller indtastningen i gatewayens formular som en del af trin 3.
  *Kilde: PF ("nemt at betale"), GAP G5, C4.*
- **FR-007**: Systemet SKAL kun registrere en betaling som gennemført, når gatewayen har bekræftet
  den direkte over for backenden. En besked fra klienten er ikke nok. *Kilde: C2.*
- **FR-008**: En afvist, annulleret eller ubekræftet betaling MÅ IKKE give en QR-kode. *Kilde: C2.*
- **FR-009**: Gentagne bekræftelser af den samme betaling SKAL give højst én betaling og ét
  udleveringsbevis. *Kilde: C2.*
- **FR-010**: Alle betalinger SKAL gennemføres i gatewayens testmiljø og vises som
  "Testbetaling". Systemet MÅ IKKE håndtere kortdata, kun tokens og status fra gatewayen.
  *Kilde: C7.*
- **FR-011**: Gæsten SKAL kunne se sine betalte, ikke udleverede frokoster og vise QR-koden igen
  efter at have lukket appen. *Kilde: INT (det skal være nemt at betale), C3.*

#### QR-kode (udleveringsbevis)

- **FR-012**: QR-koden SKAL være signeret, have en kort levetid og kun indeholde en sikker
  reference til betalingen samt det, signaturen og levetiden kræver. Den MÅ IKKE indeholde
  personoplysninger. *Kilde: GAP G3, C3.*
- **FR-013**: Gæsten SKAL kunne få en ny QR-kode til en betalt, ikke udleveret frokost, når den
  gamle er udløbet. Det er betalingen og ikke koden, der markeres som udleveret. *Kilde: C3.*

#### Scanning og udlevering

- **FR-014**: En scannerenhed (tablet eller telefon med appens scannerfunktion, ingen dedikeret
  hardware) SKAL logges ind med en enhedskonto, der kun har adgang til at scanne, og som hører
  til ét salgssted. *Kilde: GAP G1, C7, constitution "Afgrænsning".*
- **FR-015**: Scanneren SKAL aflæse koden med kameraet og sende den til serveren til validering.
  Scanneren MÅ IKKE selv godkende en kode, og scanningen MÅ IKKE kræve, at nogen skriver noget.
  *Kilde: INT (kokketid er for dyr), BPMN (Kontrollér billetboks ved stikprøve), GAP G2, C3, C4.*
- **FR-016**: Serveren SKAL godkende en kode (GRØN), hvis den er gyldig, ikke udløbet og hører til
  en bekræftet betaling, der ikke er udleveret, er gyldig i dag (FR-034) og hører til scannerens
  HUB (FR-035); ellers SKAL den afvise (RØD) med årsagen "Ugyldig kode", "Udløbet",
  "Allerede brugt" eller "Betalt til [HUB]". *Kilde: GAP G1, C3, C4.*
- **FR-017**: En bekræftet betaling SKAL højst kunne godkende én udlevering, også ved samtidige
  scanninger og ved en ny QR-kode til den samme betaling. *Kilde: C3.*
- **FR-018**: Scanneren SKAL vise GRØN, RØD eller GUL tydeligt og på afstand sammen med en kort
  besked på dansk og automatisk være klar til næste gæst. *Kilde: GAP G5, C4.*
- **FR-019**: Fra en kode er aflæst, til svaret er synligt, SKAL der gå under 2 sekunder (p95)
  ved mindst det dobbelte af spidsbelastningen (ca. 11 transaktioner i minuttet kl. 11.30–11.44
  pr. kassedata, dvs. mindst 22 i minuttet). *Kilde: KD, GAP G5, C4.*

#### Scanning uden forbindelse

- **FR-020**: Hvis scanneren ikke får svar inden for den timeout, planen fastsætter, SKAL den vise
  GUL og MÅ IKKE vise GRØN. *Kilde: GAP G5, C3.*
- **FR-021**: Ved GUL SKAL udleveringen automatisk registreres som ukontrolleret på enheden og
  sendes til serveren, når forbindelsen er tilbage. Den SKAL tælle præcis én gang, også hvis den
  sendes flere gange, eller hvis serveren nåede at godkende scanningen. *Kilde: GAP G4, C3.*
- **FR-034**: En bekræftet, ikke udleveret betaling SKAL kunne udleveres resten af dagens
  frokostservering på betalingsdagen (dansk tid). Derefter bortfalder den uden refusion, og en
  scanning giver RØD, "Udløbet". Bortfaldne betalinger SKAL kunne skelnes fra udleverede i
  datagrundlaget. *Kilde: Clarifications 2026-12-04, C3, C6.*
- **FR-035**: En betaling SKAL kunne udleveres på alle salgssteder i den HUB, den er betalt til,
  og registreres med det salgssted, hvor den blev scannet. En scanning i en anden HUB SKAL give
  RØD, "Betalt til [HUB]". *Kilde: Clarifications 2026-12-04, KD (HUB1 har tre salgssteder), C3.*
- **FR-036**: En gæst uden smartphone eller med død telefon betaler ved den eksisterende kasse
  som i dag. Fase 1 MÅ IKKE give kokkene en ny opgave for disse gæster. *Kilde: Clarifications
  2026-12-04, PF ("uden ekstra personale"), C4.*

#### Administration (kun stamdata)

- **FR-022**: Admin SKAL kunne oprette, ændre og deaktivere HUB'er, salgssteder, produkter og
  priser pr. gæstetype. En prisændring MÅ IKKE ændre beløbet på allerede gennemførte betalinger.
  *Kilde: GAP G6, KD (Prisoversigt), C7.*
- **FR-023**: Admin SKAL kunne bekræfte eller fjerne en gæsts interne gæstetype. *Kilde: C7.*
- **FR-024**: Appen MÅ IKKE indeholde rapporter eller dashboards; rapportering sker kun i Tableau.
  *Kilde: constitution "Afgrænsning".*

#### Data, udtræk og import

- **FR-025**: Systemet SKAL registrere betalinger og scanninger (godkendt, afvist og
  ukontrolleret) med HUB, salgssted, gæstetype, betalingsmetode, beløb, tidspunkt, kilde og
  Testbetaling. Manglende oplysninger registreres som "Ukendt". *Kilde: PF, INT, GAP G4, C5.*
- **FR-026**: Betaling og udlevering SKAL kunne spores til hinanden begge veje. *Kilde: C3.*
- **FR-027**: Tidspunkter SKAL gemmes i UTC og vises i dansk tid. *Kilde: KD (tidsskifte
  25/10-2026), C5.*
- **FR-028**: Data SKAL kunne trækkes ud til Tableau uden manuel bearbejdning med kun
  læseadgang. *Kilde: PF, GAP G4, C5, C6.*
- **FR-029**: Systemet SKAL kunne importere kassesystemets eksportfiler for september og oktober
  2026 som historiske data med kilde = Historisk import. En import MÅ IKKE ændre eller blandes
  sammen med appdata, og den samme fil MÅ IKKE give dubletter. *Kilde: BPMN (afstemning),
  INT (succes ses i økonomien), KD, C5, C6.*
- **FR-030**: Datagrundlaget SKAL gøre det muligt at beregne betalingsgraden som antal betalte i
  forhold til antal udleverede frokoster (inkl. ukontrollerede) i sammenlignelige perioder.
  *Kilde: BPMN (ubetalte måltider efterlader intet spor), GAP G4, C6.*

#### Generelt

- **FR-031**: Adgangen SKAL styres med rollerne Gæst, Personale og Admin samt en enhedskonto til
  scanneren. Manglende login afvises som uautoriseret, forkert rolle som forbudt. *Kilde: C7.*
- **FR-032**: Brugerfladen SKAL være på dansk og fungere på mobil, tablet og computer.
  Fejlbeskeder SKAL sige, hvad der gik galt, og hvad brugeren skal gøre nu. *Kilde: C4.*
- **FR-033**: Løsningen MÅ IKKE give køkkenpersonalet nye opgaver i forhold til BPMN as-is.
  Trinene *Udskriv papirbillet*, *Kontrollér billetboks ved stikprøve* og *Henvis gæst til
  kassen* erstattes af scanningen. *Kilde: PF ("uden ekstra personale"), INT, BPMN, GAP G2, C4.*

### Key Entities *(include if feature involves data)*

- **Bruger**: en person med login og én rolle (Gæst, Personale, Admin). En gæst har standard-HUB,
  angivet gæstetype og bekræftet gæstetype (intern/ekstern) med bekræftelsesmåde.
- **Lejer**: en virksomhed i HUB'erne, hvis medarbejdere er interne gæster; har de mailadresser
  eller domæner, en verificeret mail kan bekræftes ud fra.
- **HUB**: HUB1, HUB2, HUB3. Har et eller flere salgssteder.
- **Salgssted**: Kantinen, Kayīs, Madboderne (HUB1) og Kantinen (HUB2, HUB3). Selvstændig entitet.
- **Produkt**: fx Frokost. **Pris**: beløb i øre pr. produkt og gæstetype, med gyldighedsperiode.
- **Betaling**: én frokost betalt af én gæst; salgssted, gæstetype, betalingsmetode, beløb,
  status (afventer, bekræftet, afvist, annulleret), gatewayens reference, udleveret ja/nej,
  kilde = App, Testbetaling = Ja.
- **Udleveringsbevis (QR-kode)**: kortlivet, signeret reference til én betaling. Flere beviser kan
  høre til samme betaling over tid.
- **Scannerenhed**: enhedskonto knyttet til ét salgssted.
- **Betaling** kan desuden have status bortfaldet (ikke hentet samme dag).
- **Scanning / udlevering**: resultat (GRØN godkendt, RØD afvist med årsag, GUL ukontrolleret),
  tidspunkt, scannerenhed og (hvis kendt) betaling. Ukontrollerede udleveringer har en
  enhedsgenereret id, så de kun tæller én gang.
- **Historisk kassetransaktion / importkørsel**: salg fra kassesystemets eksportfiler med
  kilde = Historisk import; adskilt fra appdata.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En logget ind gæst kommer fra åbning af appen til en betalt QR-kode på højst 3 trin
  (tælles i flowet). *Kilde: C4.*
- **SC-002**: Svaret på en scanning er synligt på under 2 sekunder (p95) i en belastningstest med
  mindst 22 scanninger i minuttet. *Kilde: KD, C4.*
- **SC-003**: 0 udleveringer godkendes uden en bekræftet betaling, og 0 betalinger giver mere end
  én udlevering i alle misbrugstests (genbrug, udløb, forfalskning, samtidighed, ny kode,
  gentagen bekræftelse). *Kilde: GAP G1, G3, C3, C11.*
- **SC-004**: Køkkenpersonalet bruger 0 minutter på betalingskontrol, og ingen ny opgave er tilføjet
  i forhold til BPMN as-is. *Kilde: INT, BPMN, GAP G2 (KPI "0 min. manuel kontrol").*
- **SC-005**: 100 % af betalinger og scanninger fra appen har HUB, salgssted, gæstetype,
  betalingsmetode, beløb, tidspunkt, kilde og Testbetaling (eller "Ukendt"). *Kilde: C5.*
- **SC-006**: De importerede septemberdata afstemmer med kassedataene: 25.458 frokoster og
  813.675,50 kr. inkl. moms. *Kilde: KD, C6.*
- **SC-007**: En gæst, der ikke er bekræftet intern, betaler i 100 % af testene den eksterne pris.
  *Kilde: C7.*
- **SC-008**: Ved en senere pilot kan betalingsgraden måles som betalte/udleverede frokoster;
  gap-analysens forslag til mål er under 2 % ubetalte (mod 5–10 % i dag, Madkastellets estimat).
  *Kilde: GAP G1 (KPI), C6. Målet skal aftales med Madkastellet.*

---

## Assumptions

- Prisen er fast pr. frokost og afhænger kun af gæstetype (intern 30,95 kr., ekstern 61,90 kr.
  inkl. moms ifølge Prisoversigt.xlsx); der vejes eller tælles ikke.
- Én betaling dækker én frokost til den gæst, der har betalt.
- Der er én naturlig indgang til buffeten pr. salgssted, hvor scanneren kan stå (åbent
  spørgsmål i gap-analysen; antaget).
- Scannerenheden står fremme og passer sig selv; ingen skal betjene den.
- Bekræftelse af intern gæstetype via mail kræver, at admin har registreret lejernes
  maildomæner som stamdata; ellers bekræfter admin manuelt.
- Testdata ved opstart dækker HUB1–3, alle salgssteder, produkter med priser, testbrugere for
  hver rolle og gæstetype og en enhedskonto til scanneren (C10).

## Ude af scope for fase 1

- Saldo, wallet, optankning og købekort (beslutning 2/12; Madkastellets ønske om wallet
  begrundes i rapporten).
- Takeaway (fase 2, egen spec) samt mødeforplejning og lokalebooking (fase 3, kun arkitektur).
- Rapporter og dashboards i appen (kun i Tableau).
- Live-integration med kassesystemet (kun import af eksportfiler).
- Dedikeret scannerhardware og selvbetjeningstablet til gæster uden app (gap-analysens tiltag 7);
  gæster uden smartphone bruger den eksisterende kasse (FR-036).
- Rigtige betalinger (kun gatewayens testmiljø).

---

## Clarifications

### Session 2026-12-04

- Q: Hvor længe er en betalt, ikke hentet frokost gyldig, og hvad sker der så? → A: Den gælder
  resten af dagens frokostservering på betalingsdagen og bortfalder derefter uden refusion.
- Q: Må en frokost betalt til ét salgssted scannes på et andet? → A: Ja, inden for samme HUB.
  En scanning i en anden HUB afvises (RØD, "Betalt til [HUB]").
- Q: Hvordan betaler en gæst uden smartphone eller med død telefon? → A: Gæsten henvises til
  den eksisterende kasse som i dag. Det giver ingen ny opgave for kokkene.

---

## Sporbarhed (kort oversigt)

| Problem fra analysen | Kilde | Løses af |
|---|---|---|
| Det er nemt at lade være at betale | INT, PF | US1, US2, FR-005–FR-017 |
| Ingen fast kontrol, kun stikprøver | INT, BPMN, GAP G1 | US2, FR-014–FR-019 |
| Kokketid til kontrol er for dyr | INT, BPMN, GAP G2 | FR-015, FR-033, SC-004 |
| Papirbillet er det eneste bevis | BPMN, GAP G3 | FR-007, FR-012, FR-013 |
| Ubetalte måltider ses ikke i kassedata | BPMN, GAP G4 | US6, FR-025–FR-030 |
| Kø og travlhed i spidsen | KD, GAP G5 | FR-006, FR-019–FR-021, FR-035 |
| Køb skal kunne fordeles på medarbejdere og gæster | PF, INT | US4, FR-003, FR-025 |
| Ingen samlet styring på tværs af HUB'er | GAP G6 | US5, FR-022, FR-023 |
