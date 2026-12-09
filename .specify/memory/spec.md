# Feature Specification: Fase 1 – Frokostbetaling med digital betalingsbekræftelse

**Feature Branch**: `001-frokostbetaling`
**Created**: 2026-12-04
**Updated**: 2026-12-09 (afklaringer fra `/speckit-clarify`; skrevet forfra 2026-12-08 ud fra constitution versionsforslag 2.0.0)
**Status**: Draft
**Constitution**: versionsforslag 2.0.0 (afventer gruppens godkendelse; senest vedtagne version er 1.0.0)
**Input**: User description: "Fase 1 – Frokostbetaling med digital betalingsbekræftelse. Gæsten opretter
en profil, logger ind og vælger en standard-HUB. Gæsten betaler for én frokost ad gangen med kort,
Apple Pay eller MobilePay via Nets testmiljø uden saldo eller wallet. Backenden verificerer
betalingen hos Nets, før appen viser frokosten som betalt. Efter betalingen viser appen en
interaktiv, digital betalingsskærm med dato og salgssted, som gæsten viser ved buffeten. Prisen
beregnes på serveren ud fra den bekræftede gæstetype. Admin vedligeholder kun stamdata og bekræfter
gæstetyper. Betalinger registreres med HUB, salgssted, gæstetype, betalingsmetode, beløb, tidspunkt,
Kilde og Testbetaling. Historiske kassedata for september og oktober 2026 importeres, og data kan
trækkes ud til Tableau med de fire visninger a–d fra princip 6."

> **Om kildegrundlaget:** Kildefilerne (interviewnoter, BPMN as-is, gap-analyse, kassedata og
> `Prisoversigt.xlsx`) var ikke vedhæftet, da spec'en blev skrevet forfra den 8/12-2026. Oplysninger
> fra dem er overtaget fra den tidligere version af spec'en (commit `5d39169`) og fra constitution.
> Gruppen bør tjekke tal og citater mod kildefilerne ved review.

---

## Kildenøgle (constitution princip 1)

Hver user story og hvert funktionelt krav har en henvisning til sin kilde. Krav, der kun følger
af en regel i constitution, henviser til princippet (fx **C3**), men løser stadig et dokumenteret
problem. En funktion uden kilde er ikke taget med.

| Nøgle | Kilde |
| --- | --- |
| **PF** | Problemformuleringen (constitution, afsnittet "Problemformulering") |
| **INT** | Interview med Martine og Katrine, HUB1, 26/11-2026 |
| **BPMN** | BPMN as-is "Betaling i kantinen". Waste-trin: *Modtag betaling* (nødvendig waste), *Udskriv papirbillet*, *Kontrollér billetboks ved stikprøve*, *Henvis gæst til kassen*, *Afstem kassesalg mod optankninger manuelt* |
| **GAP G1–G6** | Gap-analysen: G1 intet fast kontrolpunkt, G2 kokke kontrollerer manuelt, G3 intet digitalt betalingsbevis, G4 ingen data om bortfald, G5 gæsteflow i spidsbelastningen, G6 ingen samlet styring på tværs af HUB'er |
| **KD** | Madkastellets kassedata sep–okt 2026 og `Prisoversigt.xlsx` |
| **C1–C12** | Principperne i constitution versionsforslag 2.0.0 |

Tal fra interviewet er **Madkastellets estimater** (C5) og er markeret sådan, hvor de bruges.

---

## Hvad fase 1 løser, og hvad den ikke løser

Fase 1 gør det nemt at betale digitalt og giver gæsten et synligt, digitalt betalingsbevis i
stedet for papirbilletten. Beviset er en interaktiv betalingsskærm med dato, salgssted og et
visuelt udtryk, der skifter fra dag til dag (C3). Den viser kun en betaling, som backenden har
verificeret hos Nets (C2).

| Problem fra analysen | Kilde | Fase 1 | Grad |
| --- | --- | --- | --- |
| Det er nemt at lade være at betale; 5–10 % af frokosterne betales ikke (Madkastellets estimat) | INT, PF | Nem betaling i få trin og et synligt betalingsbevis | Delvist |
| Papirbilletten er det eneste bevis | BPMN, GAP G3 | Digital betalingsskærm, der kun vises efter verificering | Ja |
| Kokketid til kontrol er for dyr | INT, BPMN, GAP G2 | Intet nyt trin for kokkene; kontrollen er frivillig | Ja |
| Kø og travlhed kl. 11.30–11.44 | KD, GAP G5 | Højst 3 trin og krav til svartid | Ja |
| Køb skal kunne fordeles på medarbejdere og gæster | PF, INT | Bekræftet gæstetype på hver betaling | Ja |
| Ingen samlet styring på tværs af HUB'er | GAP G6 | Fælles stamdata og et Tableau-dashboard for alle tre HUB'er | Ja |
| Intet fast kontrolpunkt, kun stikprøver | INT, BPMN, GAP G1 | – | Nej |
| Ubetalte måltider efterlader intet spor i data | BPMN, GAP G4 | Betalte frokoster registreres, men udleveringer gør ikke | Delvist |

**Det løser fase 1 ikke:**

- Fase 1 indfører **ikke** en fast kontrol ved buffeten. Der er ingen scanning og intet
  godkendelsestrin. En gæst, der ikke vil betale, kan stadig tage en frokost (GAP G1).
- Et skærmbillede eller en anden telefon med samme dags betalingsskærm kan stadig vises af en
  anden gæst. Dagens visuelle udtryk gør kun skærmbilleder fra tidligere dage lette at genkende.
- Appen registrerer betalinger, men ikke udleveringer. Betalingsgraden kan derfor ikke måles ud
  fra appdata alene. En før/efter-måling kræver en særskilt optælling af udleverede frokoster ved
  en eventuel pilot (C6, GAP G4).
- Gæster uden smartphone betaler stadig ved kassen som i dag.

Begrænsningerne skal fremgå af rapporten og af TO-BE-processen, hvor QR-scanning og registrering
af udlevering beskrives som en mulig senere udvidelse.

---

## User Scenarios & Testing *(mandatory)*

> MVP'en for fase 1 er User Story 1 og 2 tilsammen: en betaling, der først bekræftes, når
> backenden har verificeret den hos Nets, og en betalingsskærm, gæsten kan vise ved buffeten. Hver
> historie kan testes for sig med testdata fra opstarten (C10).

### User Story 1 – Gæsten betaler for sin frokost via Nets (Priority: P1)

En logget ind gæst åbner appen, vælger frokost på et salgssted i sin standard-HUB og betaler med
kort, MobilePay eller Apple Pay (FR-009). Gæsten udfylder betalingsoplysningerne, før betalingen
godkendes (FR-017a). Gæsten ser prisen, før betalingen godkendes. Appen
viser først frokosten som betalt, når backenden har verificeret betalingen hos Nets. Der er ingen
saldo at tanke op.

**Kilder:** PF ("nemt for gæsterne at betale"), INT (det er nemt at lade være at betale), BPMN
(*Modtag betaling*, *Afstem kassesalg mod optankninger manuelt*), GAP G3, G5, C2, C4, C7.

**Why this priority**: Uden en verificeret digital betaling er der intet at vise ved buffeten.
Betalingen er grundlaget for resten af fase 1.

**Independent Test**: Log ind som testgæst, betal en frokost i Nets testmiljø, og se, at appen
først viser frokosten som betalt efter backendens verificering. Afvis og annullér en betaling, og
se, at der ikke vises en bekræftelse.

**Acceptance Scenarios**:

1. **Given** en logget ind gæst med en standard-HUB, **When** gæsten vælger frokost, vælger
   betalingsmetode og godkender betalingen hos Nets (eller i den simulerede gateway, FR-017), og
   backenden har verificeret den, **Then**
   vises frokosten som betalt, og betalingsskærmen åbnes. Det sker på højst 3 trin (FR-010).
2. **Given** en gæst er i gang med at betale, **When** betalingen afvises eller annulleres,
   **Then** vises ingen betalingsbekræftelse, og gæsten får at vide, hvad der gik galt, og hvad
   gæsten kan gøre nu (fx prøve igen eller vælge en anden betalingsmetode).
3. **Given** klienten melder, at betalingen er gennemført, men backenden har ikke verificeret den
   hos Nets, **When** gæsten venter, **Then** vises ingen betalingsbekræftelse, og appen viser,
   at betalingen afventer bekræftelse.
4. **Given** Nets bekræfter den samme betaling flere gange eller samtidigt, **When** backenden
   behandler bekræftelserne, **Then** findes der præcis én gemt betalingsbekræftelse for
   betalingen.
5. **Given** Nets eller databasen svarer ikke inden for tidsgrænsen, **When** gæsten venter eller
   prøver igen, **Then** står betalingen som afventende, der vises ingen bekræftelse, og gæsten
   bliver ikke trukket for to frokoster.
6. **Given** en betaling, **When** den vises i appen, **Then** står den tydeligt som
   "Testbetaling".
7. **Given** MobilePay er simuleret, fordi Nets' testmiljø ikke tilbyder et MobilePay-testflow,
   **When** gæsten betaler med MobilePay, **Then** står betalingen tydeligt som "Simuleret" i
   appen og i data, og den kan skelnes fra en betaling, der er verificeret hos Nets.
8. **Given** gæsten vælger Apple Pay, **When** gæsten åbner linket (eller QR-koden) på
   telefonen og trykker "Betal med Face ID" på det simulerede ark, **Then** vises en simuleret
   Face ID-animation, betalingen godkendes i den simulerede gateway og står tydeligt som
   "Simuleret". Betalingen vises først som betalt, når backenden har verificeret den. "Annullér"
   på arket afviser betalingen.
9. **Given** gæsten har valgt kort eller MobilePay, **When** kortformularen eller mobilnummeret
   mangler eller er ugyldigt, **Then** godkendes betalingen ikke, og gæsten får at vide, hvad der
   mangler.
10. **Given** gæsten betaler med kort, **When** betalingssiden vises, **Then** står "TESTMILJØ –
    ingen rigtige penge" og "Nets testmiljø" øverst, og Nets' testkort står lige over eller ved
    siden af Nets' kortformular med et valg mellem "Visa – godkendes", "Mastercard – godkendes"
    og "Afvis betaling" og en "Kopiér"-knap til hvert felt. Nets' formular beder kun om
    kortnummer, udløbsdato og CVC og viser ingen Apple Pay- eller ekspresknap.
11. **Given** gæsten betaler med simuleret MobilePay, **When** gæsten har indtastet et
    mobilnummer og trykket "Send", **Then** godkendes betalingen først, når gæsten swiper "Swipe
    for at betale".

---

### User Story 2 – Gæsten viser sin betalingsskærm ved buffeten (Priority: P1)

Efter en bekræftet betaling åbner gæsten en tydelig, interaktiv betalingsskærm på mobilen og viser
den ved buffeten. Skærmen viser "Testbetaling", dato, salgssted og dagens visuelle udtryk. Kokkene
har intet obligatorisk trin. De kan se på skærmen, men skal ikke scanne eller godkende noget.

**Kilder:** PF ("svært at lade være", "uden ekstra personale"), INT (kontrol kun ved stikprøver,
kokketid er for dyr), BPMN (*Udskriv papirbillet*, *Kontrollér billetboks ved stikprøve*), GAP
G2, G3, C3, C4.

**Why this priority**: Betalingsskærmen er det synlige bevis, der erstatter papirbilletten, og det,
gruppen demonstrerer på en iPhone.

**Independent Test**: Efter en godkendt testbetaling åbnes betalingsskærmen på en iPhone, og dato,
salgssted, "Testbetaling" og dagens visuelle udtryk tjekkes. Med en anden dato tjekkes det, at
udtrykket er et andet.

**Acceptance Scenarios**:

1. **Given** en gæst med en bekræftet betaling fra i dag, **When** gæsten åbner betalingsskærmen,
   **Then** viser den "Testbetaling", dato, salgssted og dagens visuelle udtryk, så det kan læses
   på en armslængdes afstand.
2. **Given** betalingsskærmen er åben, **When** gæsten rører ved den, **Then** reagerer den
   synligt, så den kan skelnes fra et stillestående skærmbillede.
3. **Given** to datoer, der følger efter hinanden, **When** betalingsskærmen åbnes, **Then** er
   kombinationen af farve og symbol forskellig. **Given** to gæster, der har betalt samme dag,
   **Then** har deres skærme samme farve og symbol.
4. **Given** en klient, der beder om dagens visuelle udtryk for en fremtidig dato eller uden en
   bekræftet betaling fra i dag, **When** serveren modtager forespørgslen, **Then** udleveres
   udtrykket ikke.
5. **Given** en gæst har betalt og lukket appen, **When** gæsten åbner appen igen samme dag,
   **Then** kan gæsten åbne betalingsskærmen igen.
6. **Given** en betaling fra en tidligere dag, **When** gæsten ser sine køb, **Then** vises købet
   i historikken, men betalingsskærmen kan ikke åbnes for det. En betaling bekræftet i dag kan
   åbnes kl. 23.59 dansk tid, men ikke kl. 00.00 næste dag.
7. **Given** en betaling, der afventer, er afvist eller er annulleret, **When** gæsten forsøger at
   åbne betalingsskærmen, **Then** vises den ikke.

---

### User Story 3 – Profil, standard-HUB og den rigtige pris (Priority: P2)

En ny gæst opretter en profil, logger ind og vælger en standard-HUB. Gæsten kan angive at være
intern (medarbejder hos en lejer) og verificere en særskilt arbejdsmail fra lejeren. Gæsten er ekstern og
betaler den eksterne pris, indtil gæstetypen er bekræftet. Gæsten kan aldrig selv vælge gæstetype
eller pris ved et køb.

**Kilder:** PF ("køb fordelt på medarbejdere og gæster"), INT (ønske om opdeling på medarbejdere
og gæster), KD (intern og ekstern pris i `Prisoversigt.xlsx`; tre HUB'er og fem salgssteder), C5,
C7.

**Why this priority**: Profilen og standard-HUB'en gør betalingen hurtig, og den bekræftede
gæstetype giver ledelsen opdelingen på medarbejdere og gæster. Prisforskellen bliver et nyt sted
at snyde, hvis gæstetypen ikke er bekræftet. US1 og US2 kan testes med en testgæst fra opstarten,
derfor P2.

**Independent Test**: Opret en ny gæst, der angiver at være intern, og se den eksterne pris.
Verificér en mail fra en lejer, og se den interne pris. Send en pris eller gæstetype med et køb, og
se, at købet afvises, og at prisen er uændret.

**Acceptance Scenarios**:

1. **Given** en ny bruger, **When** brugeren opretter en profil og vælger en standard-HUB,
   **Then** er gæsten ekstern, og standard-HUB'ens salgssteder vises ved næste køb.
2. **Given** en gæst har angivet at være intern, men er ikke bekræftet, **When** gæsten køber
   frokost, **Then** beregnes den eksterne pris.
3. **Given** en gæst verificerer en arbejdsmail med et maildomæne, der er registreret for en
   lejer, via linket inden for 24 timer, **When** gæsten køber frokost, **Then** beregnes den
   interne pris.
4. **Given** en gæst verificerer en arbejdsmail, hvis domæne ikke hører til en lejer, **When**
   gæsten køber frokost, **Then** er gæsten stadig ekstern, indtil admin bekræfter gæstetypen.
5. **Given** en arbejdsmail er verificeret på én konto, **When** en anden konto forsøger at
   verificere den samme arbejdsmail, **Then** afvises forsøget, og den anden konto forbliver
   ekstern.
6. **Given** et verificeringslink, der er ældre end 24 timer eller allerede brugt, **When**
   gæsten åbner det, **Then** bekræftes gæstetypen ikke, og gæsten får at vide, at der skal sendes
   et nyt link.
7. **Given** et køb, der indeholder en pris eller en gæstetype, **When** serveren modtager det,
   **Then** afvises købet som ugyldigt input, og der oprettes ingen betaling.
8. **Given** en gæst skifter standard-HUB, **When** gæsten køber næste gang, **Then** vises den
   nye HUB's salgssteder.

---

### User Story 4 – Admin vedligeholder stamdata og bekræfter gæstetyper (Priority: P3)

Admin vedligeholder HUB'er, salgssteder, produkter, priser og lejere med maildomæner og bekræfter
gæstetyper. Admin har ingen rapporter eller dashboards i appen.

**Kilder:** GAP G6 (ingen samlet styring på tværs af HUB'er), KD (`Prisoversigt.xlsx`), C7,
constitution "Afgrænsning".

**Why this priority**: Løsningen kan køre på testdata fra opstarten (C10), men Madkastellet skal
selv kunne ændre priser og salgssteder og bekræfte interne gæster uden en udvikler.

**Independent Test**: Log ind som admin, ret prisen på frokost for eksterne gæster, og se, at det
næste køb bruger den nye pris, mens tidligere betalinger beholder deres beløb.

**Acceptance Scenarios**:

1. **Given** en admin, **When** admin opretter, ændrer eller deaktiverer en HUB, et salgssted, et
   produkt eller en pris, **Then** bruges ændringen ved næste køb, og tidligere betalinger er
   uændrede.
2. **Given** en gæst har angivet at være intern, **When** admin bekræfter gæstetypen, **Then** får
   gæsten den interne pris ved næste køb. **When** admin fjerner bekræftelsen, **Then** får gæsten
   den eksterne pris ved næste køb.
3. **Given** en gæst eller en bruger med rollen Personale, **When** brugeren forsøger at ændre
   stamdata eller gæstetyper, **Then** afvises forsøget som forkert rolle (403).
4. **Given** en bruger uden gyldigt login, **When** brugeren forsøger at bruge en beskyttet
   funktion, **Then** afvises forsøget som manglende login (401).

---

### User Story 5 – Ledelsen får et datagrundlag i Tableau (Priority: P3)

Madkastellets historiske kassedata for september og oktober 2026 importeres fra kassesystemets
eksportfiler. Et Tableau-dashboard sammenligner det registrerede frokostsalg på tværs af HUB1,
HUB2 og HUB3. Betalinger fra appen registreres med de samme oplysninger og kan trækkes ud til
Tableau uden manuel bearbejdning, adskilt fra de historiske data.

**Kilder:** PF ("datagrundlag, der viser køb fordelt på medarbejdere og gæster"), INT (succes kan
ses i økonomien), BPMN (*Afstem kassesalg mod optankninger manuelt*), GAP G4, G6, KD, C5, C6.

**Why this priority**: Dashboardet viser frokostsalgets størrelse og spidsbelastning og er
grundlaget for en senere før/efter-måling. Det kræver, at registreringen og importen virker.

**Independent Test**: Importér eksportfilerne, gennemfør et par testbetalinger, og åbn udtrækket i
Tableau. De fire visninger vises for alle tre HUB'er, appdata og historiske data kan skelnes, og
septembertallene stemmer med kassedataene.

**Acceptance Scenarios**:

1. **Given** en betaling fra appen, **When** den registreres, **Then** har den HUB, salgssted,
   gæstetype, betalingsmetode, beløb, tidspunkt, Kilde = App og Testbetaling = Ja.
2. **Given** eksportfilerne for september og oktober 2026, **When** de importeres, **Then** får
   alle rækker Kilde = Historisk import, oplysninger, der ikke findes i filerne, registreres som
   "Ukendt", og ingen betaling fra appen ændres.
3. **Given** den samme fil er importeret før, **When** den importeres igen, **Then** afvises den
   som allerede importeret, og der opstår ingen dubletter.
4. **Given** en eksportfil, hvis filnavn ikke angiver et kendt salgssted og en måned, eller som
   mangler et af de tre ark, **When** den importeres, **Then** afvises hele filen med en
   forklaring, og intet fra filen gemmes.
5. **Given** de importerede septemberdata, **When** de summeres, **Then** viser de 25.458
   registrerede frokoster og 813.675,50 kr. i frokostomsætning inkl. moms.
6. **Given** dashboardet, **When** det åbnes, **Then** indeholder det visningerne a–d fra FR-033
   for HUB1, HUB2 og HUB3, og det fremgår, at HUB1 omfatter Kantinen, Kayīs og Madboderne.
7. **Given** Tableaus adgang til data, **When** Tableau forsøger at skrive, **Then** afvises det.

---

### Edge Cases

- **Gentagne bekræftelser fra Nets**: Nets sender eller returnerer den samme bekræftelse flere
  gange, fx efter et genforsøg. Der gemmes præcis én betalingsbekræftelse, og betalingen skifter
  kun én gang til bekræftet (C2, FR-013).
- **Samtidige bekræftelser**: To bekræftelser af samme betaling ankommer på samme tid, fx én fra
  Nets og ét statusopslag fra appen. Resultatet er stadig præcis én betalingsbekræftelse (C2, C11,
  FR-013).
- **Nets svarer ikke**: Betalingen står som afventende, og der vises ingen bekræftelse. Backenden
  spørger Nets igen, indtil betalingen er afgjort. Gæsten kan vente eller annullere og bliver ikke
  trukket for to frokoster ved at prøve igen (C2, C10, FR-014).
- **Databasen svarer ikke**: Der oprettes ingen betaling, eller en igangværende betaling forbliver
  afventende. Hvis Nets har godkendt betalingen i mellemtiden, bliver den bekræftet ved næste
  statusopslag, når databasen svarer igen. Der opstår aldrig en bekræftelse uden en gemt,
  verificeret betaling (C9, C10, FR-014).
- **Gæsten mister forbindelsen efter at have godkendt hos Nets**: Når gæsten åbner appen igen,
  viser den betalingens aktuelle status ud fra backendens verificering (C2, FR-021).
- **Skærmbilleder af betalingsskærmen**: Dato og dagens visuelle udtryk gør skærmbilleder fra
  tidligere dage lette at genkende, og et stillestående billede reagerer ikke på berøring. Et
  skærmbillede fra samme dag kan stadig bruges. Det er en kendt begrænsning i fase 1 (C3).
- **Betalt frokost, der ikke hentes**: Betalingsskærmen kan åbnes til og med kl. 23.59.59 dansk
  tid på betalingsdagen. Fra kl. 00.00 vises købet kun i historikken, og frokosten bortfalder uden
  refusion. Appen ved ikke, om frokosten er hentet (Clarifications 2026-12-04 og 2026-12-09,
  FR-021).
- **Skærmen er åben ved midnat**: Er betalingsskærmen åben, når klokken bliver 00.00 dansk tid,
  lukker den eller viser, at betalingen ikke længere gælder, senest næste gang appen henter
  status fra serveren (FR-021).
- **Gæsten betaler til ét salgssted og spiser på et andet**: Skærmen viser det salgssted, der er
  betalt til. Fase 1 kontrollerer det ikke.
- **Skiftet til vintertid den 25. oktober 2026**: Kl. 11.30 dansk tid gemmes som 09.30 UTC før
  skiftet (sommertid) og som 10.30 UTC efter skiftet (vintertid) og vises som kl. 11.30 begge
  gange. Betalingsdagen og "dagens visuelle udtryk" følger den danske dato. De historiske
  kassedata er summeret pr. måned, dag og kvarter i dansk tid og har ingen tidspunkter for de
  enkelte transaktioner. Kvarterer gemmes derfor som dansk klokkeslæt, så kl. 11.30 er det samme
  kvarter før og efter skiftet (C5, FR-030, FR-031a).
- **Gæst uden smartphone eller med en død telefon**: Gæsten betaler ved den eksisterende kasse som
  i dag. Fase 1 giver ikke kokkene en ny opgave for disse gæster (Clarifications 2026-12-04,
  FR-022).
- **Prisændring midt i frokosten**: Admin ændrer prisen, mens gæster betaler. Beløbet låses, når
  betalingen oprettes, og det er dette beløb, gæsten godkender hos Nets. Betalinger, der er
  oprettet eller bekræftet før ændringen, beholder deres beløb. Den nye pris gælder kun for nye
  betalinger (FR-008).
- **Intern gæst, der ikke er bekræftet**: Gæsten betaler den eksterne pris (C7, FR-005).
- **Gæstetypen bekræftes, mens en betaling afventer**: Betalingen beholder det beløb og den
  gæstetype, den blev oprettet med. Den nye gæstetype gælder fra næste køb (FR-008).
- **Login udløber under betalingen**: En betaling, der er godkendt hos Nets, bekræftes stadig af
  backenden. Gæsten ser den, når gæsten logger ind igen.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Profil og adgang

- **FR-001**: Systemet SKAL lade en gæst oprette en profil med navn, mailadresse og adgangskode og
  logge ind og ud. *Kilde: PF ("nemt for gæsterne at betale"), C7.*
- **FR-002**: Gæsten SKAL kunne vælge og ændre en standard-HUB (HUB1, HUB2 eller HUB3). Ved et køb
  SKAL standard-HUB'ens salgssteder vises: Kantinen, Kayīs og Madboderne i HUB1 og én kantine i
  hver af HUB2 og HUB3. *Kilde: KD (tre HUB'er og fem salgssteder), GAP G6, C6, C9.*
- **FR-003**: Adgangen SKAL styres med rollerne Gæst, Personale og Admin. Manglende eller ugyldigt
  login SKAL afvises med 401, og en forkert rolle SKAL afvises med 403. Personale har ingen
  funktioner i fase 1; rollen bruges i fase 2. *Kilde: C7.*
- **FR-004**: Alt input SKAL valideres på serveren. *Kilde: C7.*

#### Gæstetype og pris

- **FR-005**: En ny gæst SKAL være ekstern. Gæsten SKAL kunne angive at være intern, men SKAL have
  den eksterne pris, indtil gæstetypen er bekræftet, enten ved en verificeret arbejdsmail med et
  maildomæne fra en lejer eller af admin. *Kilde: INT (opdeling på medarbejdere og gæster), KD
  (intern og ekstern pris), C7.*
- **FR-005a**: Arbejdsmailen SKAL være et særskilt felt på profilen, adskilt fra login-mailen.
  Den SKAL verificeres med et link, der kun virker én gang og udløber efter 24 timer. En
  arbejdsmail MÅ KUN være verificeret på én konto ad gangen; et forsøg på at verificere en
  arbejdsmail, der allerede er verificeret på en anden konto, SKAL afvises. Når arbejdsmailen er
  verificeret, og domænet er registreret for en lejer, SKAL den interne gæstetype bekræftes
  automatisk. Ændrer gæsten arbejdsmailen, SKAL den automatiske bekræftelse fjernes, indtil den nye
  mail er verificeret. *Kilde: C7 ("en mailadresse fra en lejer, som gæsten har verificeret").*
- **FR-006**: Prisen SKAL altid beregnes på serveren ud fra den bekræftede gæstetype og den pris,
  der gælder for produktet på købstidspunktet. Gæsten SKAL se prisen, før betalingen godkendes.
  *Kilde: KD (`Prisoversigt.xlsx`), C5, C7.*
- **FR-007**: Pris og gæstetype MÅ IKKE kunne vælges eller sendes fra klienten. Et køb, der
  indeholder en pris eller en gæstetype, SKAL afvises som ugyldigt input. *Kilde: C5, C7.*
- **FR-008**: Beløbet og gæstetypen SKAL låses, når betalingen oprettes. En senere prisændring
  eller ændring af gæstetypen MÅ IKKE ændre beløbet på oprettede eller bekræftede betalinger.
  *Kilde: KD (`Prisoversigt.xlsx`), C5, C9.*

#### Betaling

- **FR-009**: Gæsten SKAL kunne betale for én frokost ad gangen med kort, MobilePay eller Apple Pay
  via betalingsadapteren. Kort i Nets testmiljø er demoens hovedflow. Apple Pay simuleres altid,
  og MobilePay simuleres, hvis Nets' testmiljø ikke tilbyder et testflow (FR-017). Systemet MÅ IKKE
  have en saldo, en wallet eller optankning. *Kilde: PF,
  INT, BPMN (*Modtag betaling*, *Afstem kassesalg mod optankninger manuelt*), C2, C7,
  Clarifications 2026-12-09.*
- **FR-010**: En logget ind gæst med en standard-HUB SKAL kunne nå fra åbning af appen til
  betalingsbekræftelsen på **højst 3 trin**:
  1. Vælg frokost på et salgssted i standard-HUB'en. Forsiden viser ét kort pr. salgssted, fx
     "Frokost – Kantinen · 61,90 kr.", så valget af salgssted og frokost er ét tryk.
  2. Vælg betalingsmetode og tryk "Betal". Prisen vises på dette trin.
  3. Udfyld betalingsoplysningerne, og godkend betalingen (FR-017a).

  Et trin er én skærm. Handlinger på samme skærm (fx mobilnummer, "Send" og swipe i den
  simulerede MobilePay) tælles som ét trin. Betalingsbekræftelsen og betalingsskærmen vises
  derefter automatisk. Oprettelse af profil, login og valg af standard-HUB sker før første køb og
  tælles ikke med. *Kilde: PF ("nemt for gæsterne at betale"), GAP G5, C4.*
- **FR-011**: Backenden SKAL verificere betalingens status hos Nets, eller for en simuleret metode
  hos den simulerede gateway (FR-017), og knytte bekræftelsen til den rigtige betaling, med samme
  reference og beløb, før appen viser frokosten som betalt. En besked fra klienten er ikke nok.
  *Kilde: C2.*
- **FR-012**: En afvist, afventende eller annulleret betaling MÅ IKKE vise en bekræftelse eller
  åbne betalingsskærmen. Gæsten SKAL få at vide, hvad der gik galt, og hvad gæsten kan gøre nu.
  *Kilde: C2, C4.*
- **FR-013**: Gentagne eller samtidige bekræftelser af samme betaling SKAL føre til præcis én gemt
  betalingsbekræftelse. *Kilde: C2, C11.*
- **FR-014**: Hvis Nets eller databasen ikke svarer inden for en tidsgrænse, SKAL betalingen stå
  som afventende og MÅ IKKE blive bekræftet. Afventende betalinger SKAL kontrolleres hos Nets
  igen, indtil de er afgjort. Mens en betaling afventer, SKAL gæsten kunne vente eller annullere
  den, og gæsten MÅ IKKE blive trukket for to frokoster ved at prøve igen. *Kilde: C2, C10.*
- **FR-015**: Alle betalinger SKAL gennemføres i Nets testmiljø, eller simuleres i test-adapteren,
  hvor FR-017 tillader det, og vises tydeligt som "Testbetaling". Der MÅ IKKE bruges rigtige penge. Systemet MÅ IKKE modtage eller gemme kortdata,
  kun referencer og betalingsstatus fra Nets. *Kilde: C7.*
- **FR-016**: Kritiske fejl SKAL logges med tidspunkt og en reference til betalingen. Logs MÅ IKKE
  indeholde adgangskoder, tokens eller andre følsomme oplysninger. *Kilde: C7, C10.*
- **FR-017**: Betalingsmetoderne SKAL håndteres sådan i fase 1:

  | Metode | Fase 1 |
  | --- | --- |
  | Kort | Testes i Nets testmiljø og bruges i demoen. |
  | MobilePay | Testes i Nets testmiljø, hvis det tilbyder et MobilePay-testflow. Ellers simuleres det i test-adapteren og vises tydeligt som "Simuleret" i appen og i data. |
  | Apple Pay | Simuleres altid i test-adapteren og vises tydeligt som "Simuleret" i appen og i data. Ægte Apple Pay kræver et offentligt HTTPS-domæne og domæneverificering hos Apple, som demoopsætningen ikke har. Det begrundes i rapporten. |

  Planen SKAL dokumentere, om MobilePay blev testet i Nets testmiljø eller simuleret. En simuleret
  betaling SKAL stadig gå gennem betalingsadapteren og dens statusregler (FR-011–FR-014), men MÅ
  IKKE fremstå som verificeret hos Nets. *Kilde: C2, C7, Clarifications 2026-12-09.*
- **FR-017a**: Gæsten SKAL udfylde betalingsoplysningerne, før testmiljøet eller simuleringen
  godkender betalingen:

  | Metode | Gæsten skal |
  | --- | --- |
  | Kort | Udfylde kortnummer, udløbsdato og CVC i Nets' kortformular og intet andet. Appen sender ingen kontaktoplysninger til Nets, og Nets beder ikke om mail, telefon, navn eller adresse (dataminimering). Nets' egne wallet- og ekspresknapper (fx Apple Pay) er slået fra, så kortformularen kun tilbyder kort. Formularen vises inde i appens betalingsside, men felterne tilhører Nets, så kortdata aldrig når vores server (FR-015). Lige over eller ved siden af formularen viser appen Nets' testkort: gæsten vælger "Visa – godkendes", "Mastercard – godkendes" eller "Afvis betaling" og får kortnummer, udløbsdato og CVC i den rækkefølge, de skal indsættes, med en "Kopiér"-knap til hvert felt. "Afvis betaling" bruger Nets' testkort, der afvises, så afvisningen kommer fra Nets. Appen kan ikke selv udfylde Nets' felter. |
  | MobilePay | Indtaste et dansk mobilnummer på 8 cifre og trykke "Send". Ved et ægte testflow sker det hos Nets/MobilePay. Ved simulering viser appen en simuleret MobilePay-skærm med en knap "Brug testnummer", der udfylder feltet. Efter "Send" viser skærmen en simuleret anmodning, som gæsten godkender ved at swipe "Swipe for at betale". Nummeret valideres på serveren, men gemmes og logges ikke. |
  | Apple Pay | Godkende på et simuleret Apple Pay-ark på telefonen. Appen viser et link og på computeren også en QR-kode, som åbnes på telefonen. Arket viser beløb, salgssted og knappen "Betal med Face ID". Et tryk viser en simuleret Face ID-animation og godkender i den simulerede gateway. "Annullér" afviser betalingen. Linket virker kun for den ene betaling og udløber. Simuleringen beder ikke om kortdata eller andre oplysninger, bruger ikke Nets' rigtige Apple Pay og bruger ikke enhedens rigtige Face ID. |

  En betaling MÅ IKKE godkendes, før oplysningerne er udfyldt og gyldige. Ved manglende eller
  ugyldige oplysninger SKAL gæsten få at vide, hvad der mangler, og betalingen forbliver ikke
  godkendt.

  Alle betalingsskærme SKAL øverst vise et tydeligt banner, så ingen kan tro, at de betaler
  rigtige penge:
  - "TESTMILJØ – ingen rigtige penge" og "Testbetaling" på alle skærme
  - "Nets testmiljø" ved betaling hos Nets
  - "Simuleret" ved simulerede metoder

  De simulerede skærme MÅ IKKE bruge Apples eller MobilePays logoer. Teksten "Apple Pay
  (simuleret)" og "MobilePay (simuleret)" er nok. *Kilde: PF ("nemt for gæsterne at betale"),
  C7 (betalingen "vises tydeligt som Testbetaling"; kort, Apple Pay og MobilePay), C3 og FR-023
  (demoen på iPhone viser, hvordan gæsten betaler), C2, C4, Clarifications 2026-12-09.*

#### Digital betalingsbekræftelse

- **FR-018**: Efter en bekræftet betaling SKAL gæsten kunne åbne en tydelig, interaktiv
  betalingsskærm på mobilen. Skærmen SKAL vise "Testbetaling", dato og salgssted og kunne læses på
  en armslængdes afstand. *Kilde: BPMN (*Udskriv papirbillet*), GAP G3, C3, C4.*
- **FR-019**: Betalingsskærmens visuelle udtryk SKAL skifte fra dag til dag og være ens for alle
  betalinger samme dag, så kokkene kan genkende dagens udtryk, og skærmbilleder fra tidligere dage
  er lette at genkende. Dagens visuelle udtryk SKAL bestå af:
  - en baggrundsfarve fra en fast palet på 7 farver
  - et stort symbol fra et fast sæt på 12 symboler
  - ugedag og dato med stor tekst

  Kombinationen af farve og symbol SKAL udledes på serveren af den danske dato og en hemmelig
  nøgle, så den ikke kan forudsiges ud fra datoen alene. To dage i træk MÅ IKKE have samme
  kombination. Serveren SKAL kun udlevere kombinationen for en bekræftet betaling fra i dag. Farven
  MÅ IKKE være den eneste information; symbolet og teksten skal kunne skelnes uden farvesyn.
  *Kilde: C3, C4, GAP G3, Clarifications 2026-12-09.*
- **FR-020**: Betalingsskærmen SKAL reagere synligt på berøring, så den kan skelnes fra et
  stillestående skærmbillede. *Kilde: C3 ("interaktiv betalingsskærm").*
- **FR-021**: Gæsten SKAL kunne se sine køb og åbne betalingsskærmen igen efter at have lukket
  appen. Betalingsskærmen kan kun åbnes på betalingsdagen, til og med kl. 23.59.59 dansk tid.
  Fra kl. 00.00 dansk tid vises købet kun i historikken, og frokosten bortfalder uden refusion.
  Gyldigheden afgøres på serveren ud fra betalingens bekræftelsestidspunkt omregnet til dansk dato.
  *Kilde: C3, Clarifications 2026-12-04 og 2026-12-09.*
- **FR-022**: Frokostflowet MÅ IKKE forudsætte scanning eller et særskilt godkendelsestrin for
  kokkene, og løsningen MÅ IKKE give køkkenpersonalet nye opgaver i forhold til BPMN as-is. For
  gæster, der betaler i appen, erstatter betalingsskærmen *Udskriv papirbillet*, og *Kontrollér
  billetboks ved stikprøve* bliver til et frivilligt blik på skærmen. Gæster uden smartphone
  betaler ved kassen som i dag. Udleveringen registreres ikke. *Kilde: PF ("uden at det kræver
  ekstra personale"), INT (kokketid er for dyr), BPMN, GAP G2, C3.*
- **FR-023**: Demoen SKAL vise på en iPhone i browseren, hvordan gæsten betaler og fremviser
  betalingsskærmen ved buffeten. *Kilde: C3, C10.*

#### Ydeevne og brugerflade

- **FR-024**: Opslag af betalingsstatus i systemets egne funktioner SKAL svare på under 2 sekunder
  (p95) ved mindst det dobbelte af spidsbelastningen. Kassedataene viser op til ca. 11
  transaktioner pr. minut kl. 11.30–11.44, så testen SKAL dække mindst 22 transaktioner pr.
  minut. Planen SKAL beskrive målingen. *Kilde: KD, GAP G5, C4.*
- **FR-025**: Brugerfladen SKAL være på dansk og fungere på mobil, tablet og computer. Fejlbeskeder
  SKAL forklare, hvad der gik galt, og hvad brugeren skal gøre nu. *Kilde: C4.*

#### Administration (kun stamdata)

- **FR-026**: Admin SKAL kunne oprette, ændre og deaktivere HUB'er, salgssteder, produkter, priser
  pr. gæstetype og lejere med deres maildomæner. En deaktiveret HUB eller et deaktiveret salgssted
  vises ikke ved nye køb, men tidligere betalinger bevares. *Kilde: GAP G6, KD (`Prisoversigt.xlsx`),
  C7, C9.*
- **FR-027**: Admin SKAL kunne bekræfte en gæsts interne gæstetype og fjerne bekræftelsen igen.
  *Kilde: C7.*
- **FR-028**: Appen MÅ IKKE indeholde rapporter eller dashboards. Rapportering sker kun i Tableau.
  *Kilde: constitution "Afgrænsning".*

#### Data, import og Tableau

- **FR-029**: Hver betaling SKAL registreres med HUB, salgssted, gæstetype (låst ved købet),
  betalingsmetode, beløb, tidspunkt, Kilde (App eller Historisk import) og Testbetaling (Ja eller
  Nej) i hvert sit felt. Alle betalinger fra appen har Kilde = App og Testbetaling = Ja. En
  betaling fra appen har også en betalingskanal (Nets testmiljø eller Simuleret), så simulerede
  betalinger kan filtreres fra (FR-017). *Kilde: PF,
  INT, C5, C7.*
- **FR-030**: Tidspunkter SKAL gemmes i UTC og vises i dansk tid. *Kilde: KD (skiftet til
  vintertid 25/10-2026 ligger i datasættet), C5.*
- **FR-031**: Systemet SKAL kunne importere kassesystemets eksportfiler for september og oktober
  2026 med Kilde = Historisk import. Oplysninger, der ikke findes i filerne, SKAL registreres som
  "Ukendt". En import MÅ IKKE ændre eller blandes sammen med appdata, og en fil, der importeres
  igen, MÅ IKKE give dubletter. *Kilde: BPMN (*Afstem kassesalg mod optankninger manuelt*), INT
  (succes kan ses i økonomien), KD, C5, C6.*
- **FR-031a**: Importen SKAL læse kassesystemets Excel-eksportfiler (`.xlsx`), én fil pr.
  salgssted og måned, fx `HUB1 Kantinen 2026-09-01 - 2026-09-30.xlsx`. Salgssted, HUB og måned
  SKAL læses af filnavnet. Hver fil har tre summerede ark:
  - *PLU rapport Total*: antal og beløb inkl. moms pr. vare (PLU) for måneden
  - *PLU rapport Total (2)*: antal pr. vare pr. dag
  - *Time rapport*: antal transaktioner pr. kvarter for måneden

  PLU 378 er frokost til interne gæster, og PLU 381 er frokost til eksterne gæster. Øvrige varer
  SKAL importeres som andet salg, så de ikke tælles som frokost. Filerne har ingen
  enkelttransaktioner, så data SKAL gemmes på det niveau, filerne har (måned, dag og kvarter), og
  kvarterer SKAL gemmes som dansk klokkeslæt. Betalingsmetode findes ikke i filerne og
  registreres som "Ukendt". En fil, der allerede er importeret (samme indhold), SKAL afvises uden
  ændringer. En fil med et ukendt salgssted, en ugyldig måned eller et manglende ark SKAL afvises
  helt. Beløb SKAL omregnes til heltal i øre (C9). *Kilde: KD, C5, C6, C9, Clarifications
  2026-12-09.*
- **FR-032**: Data SKAL kunne trækkes ud til Tableau uden manuel bearbejdning, fx med en
  CSV-eksport eller et view, der kun kan læses fra. Tableau MÅ IKKE have skriveadgang. Appdata og
  historiske data SKAL kunne skelnes på Kilde og testbetalinger på Testbetaling. *Kilde: PF, C5,
  C6.*
- **FR-033**: Tableau-dashboardet SKAL sammenligne det registrerede frokostsalg på tværs af HUB1,
  HUB2 og HUB3 ud fra kassedataene og have fire visninger:
  - **a.** frokostomsætning inkl. moms pr. HUB i september 2026
  - **b.** antal registrerede frokoster pr. HUB i september 2026
  - **c.** antal registrerede frokoster pr. måned og pr. HUB i september og oktober 2026
  - **d.** kasseaktivitet pr. kvarter og pr. HUB i september 2026 fra kl. 11.00 til 13.59 (dansk
    tid), dvs. 12 kvarterer pr. HUB

  Det SKAL fremgå, at HUB1 omfatter Kantinen, Kayīs og Madboderne, mens HUB2 og HUB3 hver omfatter
  én kantine. *Kilde: PF, INT, GAP G6, KD, C6.*
- **FR-034**: Datagrundlaget SKAL indeholde antal betalte frokoster fra appen pr. HUB, salgssted og
  dag, så det ved en eventuel pilot kan sammenholdes med en særskilt optælling af udleverede
  frokoster. Appen måler ikke selv betalingsgraden. *Kilde: BPMN (ubetalte måltider efterlader
  intet spor), GAP G4, C6.*

### Key Entities *(include if feature involves data)*

Navne i kode, API og database er på engelsk (constitution "Teknologiske rammer"). De danske navne
er visningsnavne. Den endelige datamodel fastlægges i planen.

- **Bruger** (`User`): en person med login og én rolle (`guest`, `staff`, `admin`). En gæst har
  en standard-HUB, en angivet gæstetype, en valgfri arbejdsmail (adskilt fra login-mailen, højst
  verificeret på én konto ad gangen) og en bekræftet gæstetype med bekræftelsesmåde (verificeret
  arbejdsmail eller admin).
- **Mailverificering** (`EmailVerification`): et link til en arbejdsmail, der kun virker én gang
  og udløber efter 24 timer.
- **Lejer** (`Tenant`): en virksomhed i HUB'erne, hvis medarbejdere er interne gæster. Har et
  eller flere maildomæner (`TenantEmailDomain`).
- **HUB** (`Hub`): HUB1, HUB2 og HUB3. Har et eller flere salgssteder.
- **Salgssted** (`SalesPoint`): Kantinen, Kayīs og Madboderne i HUB1 og én kantine i hver af HUB2
  og HUB3. En selvstændig entitet, der hører til én HUB.
- **Produkt** (`Product`): fx Frokost.
- **Pris** (`Price`): beløb inkl. moms i øre pr. produkt og gæstetype med en gyldighedsperiode.
- **Betaling** (`Payment`): én frokost betalt af én gæst i appen. Har bruger, salgssted (og
  dermed HUB), gæstetype (`internal`, `external`), betalingsmetode (`card`, `mobilepay`,
  `apple_pay`), betalingskanal (`nets_test`, `simulated`), beløb i øre, status (`pending`,
  `confirmed`, `declined`, `cancelled`, `expired`), gatewayens reference, tidspunkt i UTC, Kilde
  (altid `app`) og Testbetaling (altid Ja). Historiske salg er ikke betalinger, men
  `HistoricalSale`.
- **Betalingsbekræftelse** (`PaymentConfirmation`): den bekræftelse, backenden har verificeret hos
  Nets eller den simulerede gateway (FR-011). Højst én pr. betaling.
- **Historisk kassetransaktion** (`HistoricalSale`) og **importkørsel** (`ImportRun`): salg fra
  kassesystemets eksportfiler med Kilde = Historisk import og Testbetaling = Nej, og den kørsel,
  der importerede dem. Betalingsmetode er altid "Ukendt", og gæstetype er "Ukendt" for varer uden
  for PLU 378/381.
  De historiske data er summerede: salg pr. salgssted, måned og vare (antal og beløb i øre), salg
  pr. salgssted, dag og vare (antal) og transaktioner pr. salgssted, måned og kvarter (dansk
  klokkeslæt). PLU-koden giver salgstype (frokost eller andet) og gæstetype. En `ImportRun` har
  filnavn, filens hash, salgssted, måned, tidspunkt og antal rækker.
  Holdes adskilt fra appdata.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En logget ind gæst med en standard-HUB kommer fra åbning af appen til
  betalingsbekræftelsen på højst 3 trin, talt ved en gennemgang af flowet. *Kilde: C4.*
- **SC-002**: Opslag af betalingsstatus svarer på under 2 sekunder for 95 % af kaldene i en
  belastningstest med mindst 22 transaktioner pr. minut. *Kilde: KD, C4.*
- **SC-003**: I de automatiske tests vises 0 betalingsbekræftelser uden en betaling, som backenden
  har verificeret hos Nets, og 0 betalinger får mere end én gemt betalingsbekræftelse. Testene
  dækker afviste, annullerede og afventende betalinger, manglende svar og gentagne og samtidige
  bekræftelser. *Kilde: C2, C11.*
- **SC-004**: En gæst, der ikke er bekræftet intern, betaler den eksterne pris i 100 % af testene,
  og et køb med en pris eller gæstetype fra klienten afvises i 100 % af testene. *Kilde: C5, C7.*
- **SC-005**: Køkkenpersonalet har ingen obligatoriske trin og ingen nye opgaver i TO-BE i forhold
  til BPMN as-is. *Kilde: INT, BPMN, GAP G2, C3.*
- **SC-006**: Betalingsskærmen er demonstreret på en iPhone efter en godkendt testbetaling i Nets
  testmiljø med "Testbetaling", dato, salgssted og dagens visuelle udtryk. En automatisk test over
  mindst 60 datoer i træk viser, at to dage i træk aldrig har samme kombination af farve og
  symbol. *Kilde: C3, C11.*
- **SC-007**: 100 % af betalingerne fra appen har HUB, salgssted, gæstetype, betalingsmetode, beløb,
  tidspunkt, Kilde = App og Testbetaling = Ja. *Kilde: C5.*
- **SC-008**: De importerede septemberdata stemmer med kassedataene: 25.458 registrerede frokoster
  og 813.675,50 kr. i frokostomsætning inkl. moms. En gentaget import giver 0 dubletter, og 0
  appbetalinger ændres. *Kilde: KD, C5, C6.*
- **SC-009**: Dashboardet viser visning a–d for alle tre HUB'er, og visning d viser 12 kvarterer
  pr. HUB. *Kilde: KD, C6.*
- **SC-010**: Kl. 11.30 dansk tid gemmes som 09.30 UTC i september og som 10.30 UTC efter den 25.
  oktober 2026 og vises som kl. 11.30 begge gange. *Kilde: KD, C5.*
- **SC-011**: Ved en senere pilot kan betalingsgraden måles som betalte frokoster fra appen i
  forhold til en særskilt optælling af udleverede frokoster. Gap-analysen foreslår et mål på under
  2 % ubetalte frokoster mod 5–10 % i dag (Madkastellets estimat). Målet skal aftales med
  Madkastellet. *Kilde: GAP G1, G4, INT, C6.*

---

## Assumptions

- Prisen er fast pr. frokost og afhænger kun af gæstetypen: intern 30,95 kr. og ekstern 61,90 kr.
  inkl. moms ifølge `Prisoversigt.xlsx`. Der vejes eller tælles ikke.
- Én betaling dækker én frokost til den gæst, der har betalt. Gæsten kan købe flere frokoster
  samme dag som separate betalinger, og hver har sin egen betalingsskærm.
- Et køb gælder samme dag. Forudbestilling og afhentningstidspunkt hører til takeaway i fase 2.
- Login huskes på gæstens enhed, så en gæst normalt ikke skal logge ind ved hvert køb. Et nyt
  login tælles ikke med i de 3 trin i FR-010.
- Dagens visuelle udtryk (farve og symbol, FR-019) er ens for alle gæster og salgssteder samme
  dag. Den hemmelige nøgle er en secret og ligger i `.env`, ikke i git (C7). Det konkrete valg af
  de 7 farver og 12 symboler fastlægges i planen.
- En arbejdsmail bekræfter den interne gæstetype, når gæsten har verificeret den (FR-005a), og
  domænet er registreret for en lejer. Ellers bekræfter admin manuelt. En bekræftelse gælder, til
  admin fjerner den, eller gæsten ændrer arbejdsmailen. Der er ingen periodisk genverificering i
  fase 1.
- Nets testmiljø understøtter kort. Om det også tilbyder et MobilePay-testflow, undersøges i
  planen; FR-017 angiver, hvad der sker i begge tilfælde. Apple Pay simuleres altid.
- Tidsgrænserne er fastlagt i planen (research R5): Nets svarer inden for 8 sekunder, databasen
  inden for 3 sekunder (forbindelse) og 5 sekunder (forespørgsel), og en betaling udløber, hvis den
  har afventet i 15 minutter.
- Kassesystemets eksportfiler angiver dage og kvarterer i dansk tid.
- Eksportfilerne er de summerede Excel-filer, som FR-031a beskriver: ti filer (fem salgssteder ×
  september og oktober). Formatet er overtaget fra gruppens tidligere analyse (research 2026-12-07,
  R8). Kildefilerne ligger ikke i repoet, så arknavne og kolonner tjekkes mod filerne, når
  importen bygges.
- Dashboardets visninger a–d bygger på de historiske kassedata. Appens testbetalinger ligger i det
  samme udtræk, men kan filtreres fra på Kilde og Testbetaling.
- Profilen indeholder kun de oplysninger, fase 1 bruger: navn, mailadresse, adgangskode,
  standard-HUB og gæstetype.
- Testdata ved opstart dækker HUB1–3, alle salgssteder, produkter med priser, lejere med
  maildomæner og testbrugere for hver rolle og gæstetype (C10).
- Demoen køres i browseren, også på iPhone via en adresse, telefonen kan nå (C10).

## Uden for omfanget

- QR-scanning, scannerenheder og godkendelsestrin for kokkene (mulig senere udvidelse, beskrives i
  TO-BE).
- Registrering af den faktiske udlevering.
- Takeaway (fase 2, egen spec).
- Mødeforplejning og lokalebooking (fase 3; kun arkitekturen skal kunne udvides).
- Live-integration med kassesystemet. Kassedata importeres kun fra eksportfiler.
- Saldo, wallet, optankning og købekort.
- Rapporter og dashboards i appen (kun i Tableau).
- Selvbetjeningstablet til gæster uden app. Gæster uden smartphone bruger den eksisterende kasse.
- Rigtige betalinger. Der betales kun i Nets testmiljø.
- Ægte Apple Pay. Apple Pay er kun simuleret i fase 1 (FR-017).
- Refusion af betalte frokoster, der ikke bliver hentet.

---

## Clarifications

### Session 2026-12-04 (gruppens beslutninger, stadig gældende)

- Q: Hvor længe er en betalt, ikke hentet frokost gyldig, og hvad sker der så? → A: Den gælder
  resten af betalingsdagen og bortfalder derefter uden refusion.
- Q: Hvordan betaler en gæst uden smartphone eller med en død telefon? → A: Gæsten betaler ved den
  eksisterende kasse som i dag. Det giver ingen ny opgave for kokkene.

Spørgsmålet om, hvorvidt en frokost må scannes på et andet salgssted, er bortfaldet, fordi der ikke
scannes i fase 1 (constitution 2.0.0).

### Session 2026-12-09

- Q: Skal en gæst verificere en særskilt arbejdsmail fra lejeren, eller tæller login-mailen som
  lejer-mail? → A: Særskilt arbejdsmail på profilen, verificeret med et link, der kun virker én
  gang og udløber efter 24 timer. En arbejdsmail kan kun være verificeret på én konto ad gangen.
  Et lejerdomæne bekræfter den interne gæstetype automatisk.
- Q: Skal betalingsskærmen kunne åbnes indtil midnat dansk tid på betalingsdagen, eller kun indtil
  frokostserveringen slutter? → A: Til og med kl. 23.59.59 dansk tid på betalingsdagen. Fra
  kl. 00.00 vises købet kun i historikken.
- Q: Hvad skal "dagens visuelle udtryk" på betalingsskærmen konkret bestå af, og hvem bestemmer
  det? → A: En baggrundsfarve fra en fast palet på 7 og et stort symbol fra et fast sæt på 12,
  udledt på serveren af den danske dato og en hemmelig nøgle. To dage i træk har aldrig samme
  kombination. Ugedag og dato vises med stor tekst.
- Q: Hvilke betalingsmetoder skal virke rigtigt i Nets testmiljø, hvilke må simuleres, og hvilke
  udskydes? → A: Kort testes i Nets testmiljø og er demoens hovedflow. MobilePay testes i Nets
  testmiljø, hvis der findes et testflow, og simuleres ellers med tydelig markering. Apple Pay
  simuleres altid med tydelig markering. Før godkendelsen udfylder gæsten en kortformular hos
  Nets (kort), indtaster et mobilnummer (MobilePay) eller trykker to gange på en simuleret
  Apple Pay-knap (Apple Pay). (Gruppen rettede Apple Pay fra "udskudt" til "simuleret" i samme
  session.) Under planlægningen præciserede gruppen testoplevelsen:
  - Alle betalingsskærme viser "TESTMILJØ – ingen rigtige penge".
  - Kort: Nets' kortformular indlejret i appen, med Nets' testkort og "Kopiér"-knapper nederst.
    Automatisk udfyldning af Nets' felter er ikke mulig.
  - Simuleret MobilePay: mobilnummer, "Send" og "Swipe for at betale".
  - Simuleret Apple Pay: to tryk eller Face ID/Touch ID via WebAuthn.

  Constitution-forslaget (princip 2 og 7) er præciseret, så simulering er tilladt.
- Q: Hvilket filformat og hvilket detaljeniveau har kassesystemets eksportfiler, som importen skal
  læse? → A: Kassesystemets Excel-filer (`.xlsx`), én pr. salgssted og måned, med tre summerede
  ark (pr. måned, pr. dag og pr. kvarter). PLU 378/381 er intern/ekstern frokost. Dubletter
  forhindres med filens hash og unikke nøgler pr. salgssted, periode og vare. (Første svar var
  "CSV med én række pr. transaktionslinje". Gruppen rettede det under `/speckit-plan`, da
  researchen fra 2026-12-07 viste, at de rigtige filer er summerede Excel-filer.)
- Q (efter browsertest af betalingssiden under `/speckit-implement`): Hvordan skal kortformularen
  og Apple Pay opføre sig? → A: Gruppen besluttede tre ændringer:
  - Nets' kortformular viste en ekspresknap med Nets' rigtige Apple Pay (pay.apple.com med
    QR-kode). Den slås fra pr. betaling, så kortbetalingen kun tilbyder kort. Apple Pay går kun
    gennem den simulerede gateway (princip 2 og 7).
  - Nets bad om mail, telefon, navn og adresse. Appen sender ingen kontaktoplysninger, og Nets
    beder kun om kortnummer, udløbsdato og CVC (dataminimering).
  - Simuleret Apple Pay erstatter to tryk og WebAuthn med et iOS-lignende ark på telefonen, åbnet
    via et link eller en QR-kode: "Betal med Face ID" viser en simuleret Face ID-animation og
    godkender; "Annullér" afviser. Bekræftelsen vises stadig først efter backendens
    verificering (C2).
  - Testkort-panelet står lige over eller ved siden af formularen med et valg mellem "Visa –
    godkendes", "Mastercard – godkendes" og "Afvis betaling".

---

## Sporbarhed (oversigt)

| Problem fra analysen | Kilde | Løses af |
| --- | --- | --- |
| Det er nemt at lade være at betale | INT, PF | US1, US2, FR-009–FR-021 (inkl. FR-017a) |
| Papirbilletten er det eneste bevis | BPMN, GAP G3 | US2, FR-011, FR-017a, FR-018–FR-021 |
| Kokketid til kontrol er for dyr | INT, BPMN, GAP G2 | FR-022, SC-005 |
| Kø og travlhed i spidsbelastningen | KD, GAP G5 | FR-010, FR-024, SC-001, SC-002 |
| Køb skal kunne fordeles på medarbejdere og gæster | PF, INT | US3, FR-005, FR-005a, FR-006–FR-008, FR-029 |
| Ingen samlet styring på tværs af HUB'er | GAP G6 | US4, US5, FR-026, FR-027, FR-033 |
| Ubetalte måltider efterlader intet spor | BPMN, GAP G4 | US5, FR-029–FR-034, FR-031a (delvist) |
| Intet fast kontrolpunkt | INT, BPMN, GAP G1 | Ikke i fase 1; senere udvidelse |
