<!--
Sync Impact Report
Version: 2.0.0 → 2.1.0 (lokalt godkendt som arbejdsgrundlag for den selvstændige
implementering på jazmin-implementation; ikke godkendt på vegne af gruppen)
Modified: Princip 2 (Betalingsstatus bekræftes af Nets → Betaling verificeres af
betalingsgatewayen; Nets/Nexi og FakePaymentGateway); princip 7
(betalingssikkerhed, testbetalinger og API-nøgler); princip 11 (test- og dokumentationskrav).
Added: Princip 12, Multiplatform og fremtidig distribution.
Renumbered: AI og ejerskab flyttes fra princip 12 til princip 13.
Removed: Ingen principper eller afsnit.
Scope: Denne godkendelse gælder kun den selvstændige implementering på jazmin-implementation.
Gruppens godkendelse følger fortsat governance-reglen nedenfor og er ikke hævdet her.
Follow-up completed 2026-12-08: Spec, Plan, Tasks, kontrakter, datamodeller, research og
quickstarts er afstemt mod princip 12/13 og betalingsgateways. Implementering og eksterne
Nets/native-verifikationer er fortsat ikke gennemført.
-->

# Madkastellet Kantineplatform Constitution

Denne constitution fastlægger principper, kvalitetskrav og teknologiske rammer for Madkastellet
Kantineplatform, som afprøver digital frokostbetaling og synlig betalingsbekræftelse i KLP's
tre HUB-kantiner i Ørestad. Den gælder for al spec, plan, kode, test og dokumentation i projektet.

Constitution beskriver ikke skærme, funktioner eller arkitektur i detaljer:

- Skærme og detaljerede funktioner beskrives i spec med `$speckit-specify`.
- Den detaljerede arkitektur, datamodellen og begrundelserne for valgene beskrives i planen med
  `$speckit-plan`.

Projektets kontekst, problemformulering og afgrænsning står efter principperne.

## Kerneprincipper

Nøgleordene betyder:

- **SKAL**: et krav, der altid skal være opfyldt.
- **MÅ IKKE**: et forbud.
- **BØR**: en anbefaling. En afvigelse SKAL begrundes i planens Constitution Check.

Hvert princip har en begrundelse og en beskrivelse af, hvordan vi tjekker, at det er opfyldt.

### 1. Sporbarhed fra observation til kode

- Hver funktion i spec SKAL kunne føres tilbage til problemformuleringen eller til et
  touchpoint, en pain eller et ønske fra brugerrejsen, interviewet, BPMN-modellen eller
  gap-analysen.
- Det gælder også takeaway, hvor værdien ifølge interviewet ligger i bestilling og planlægning og
  ikke i betalingskontrol.
- En funktion, der ikke løser et dokumenteret problem for ledelsen, personalet eller gæsterne,
  MÅ IKKE bygges.

**Begrundelse:** Løsningen skal løse de problemer, analysen har dokumenteret, og ikke dem, vi
forestiller os. Sporbarheden gør, at vi kan forklare, hvorfor hver funktion findes, og den holder
omfanget nede frem mod afleveringen.

**Sådan tjekker vi det:** Hver funktion i spec har en henvisning til sin kilde, fx
problemformuleringen eller en bestemt pain i brugerrejsen. Ved review af spec tjekker vi, at ingen
funktion mangler en henvisning. En funktion uden en dokumenteret kilde fjernes fra spec.

### 2. Betaling verificeres af betalingsgatewayen

- Backenden SKAL verificere betalingens status hos den valgte betalingsgateway og knytte
  bekræftelsen til den rigtige transaktion, før appen viser frokosten som betalt eller sender en
  betalt takeaway-bestilling til køkkenet. Den reelle integration bruger Nets/Nexi testmiljø;
  automatiske tests og offline demo kan bruge FakePaymentGateway.
- Appen SKAL understøtte en reel integration med Nets/Nexi testmiljø. Betaling med testkort
  gennem Nets SKAL afprøves og dokumenteres.
- FakePaymentGateway SKAL kunne bruges til automatiske tests og offline demonstration. Den
  simulerede betaling SKAL være tydeligt adskilt fra en betaling gennem Nets testmiljø.
- En afvist, afventende eller annulleret betaling MÅ IKKE vise en bekræftelse eller
  blive sendt til køkkenet som betalt.
- Gentagne bekræftelser af samme betaling SKAL føre til én gemt betalingsbekræftelse
  og højst én takeaway-bestilling.

**Begrundelse:** Den digitale betalingsbekræftelse skal vise en status, backenden har
verificeret hos Nets. En særskilt fake-gateway gør automatiske tests og offline demo mulig,
uden at en simuleret betaling kan forveksles med en Nets-testbetaling. Genforsøg og gentagne
bekræftelser er en del af et betalingsflow.

**Sådan tjekker vi det:** Vi gennemfører og dokumenterer en testkortbetaling i Nets/Nexi
testmiljø og viser, at appen først bekræfter betalingen efter backendens verificering.
Automatiske tests dækker afvisning, annullering, afventende status og gentagne bekræftelser.
Separate automatiske tests og en offline demonstration bruger FakePaymentGateway og viser,
at deres simulerede status tydeligt kan skelnes fra Nets-testbetalinger.

### 3. Digital betalingsbekræftelse ved frokost

- Gæsten SKAL kunne åbne en tydelig, interaktiv betalingsskærm på mobilen efter
  en bekræftet betaling. Skærmen SKAL vise dato og salgssted, og det visuelle udtryk
  BØR skifte fra dag til dag, så ældre skærmbilleder er lettere at genkende.
- Demoen SKAL vise, hvordan gæsten kan fremvise betalingsskærmen ved buffeten.
  Appen registrerer betalingens status. En fysisk udlevering registreres ikke i fase 1.
- Frokostflowet MÅ IKKE forudsætte scanning eller et særskilt godkendelsestrin for kokkene.

**Begrundelse:** Skærmen giver gæsten et synligt betalingsbevis og mindsker værdien af
gamle skærmbilleder. Samme dags skærmbilleder kan stadig kopieres, og en visning af
betalingen dokumenterer ingen fysisk udlevering.

**Sådan tjekker vi det:** Vi åbner skærmen på en iPhone efter en godkendt testbetaling
og tjekker dato, salgssted og dagens visuelle udtryk. Vi gennemgår TO-BE-processen
og tjekker, at gæsten kan vise skærmen uden et obligatorisk trin for kokkene.

### 4. Hurtigt og enkelt i frokosttravlheden

- Gæsten SKAL kunne betale og bestille i få trin. Spec SKAL angive det højeste antal
  trin fra åbning af appen til betalingsbekræftelsen og til en bekræftet takeaway-bestilling.
- Brugerfladen SKAL være på dansk og fungere på mobil, tablet og computer.
- Fejlbeskeder SKAL forklare, hvad der gik galt, og hvad brugeren skal gøre nu.
- Egne API-kald til opslag af betalingsstatus SKAL svare på under 2 sekunder (p95).
  Kassedata viser op til ca. 11 transaktioner pr. minut kl. 11.30–11.44.
  Belastningstesten SKAL mindst dække det dobbelte, og planen SKAL beskrive målingen.

**Begrundelse:** Frokostserveringen er samlet i et kort tidsrum. Få trin og en
tydelig betalingsstatus hjælper gæsterne med at komme hurtigt igennem købet.

**Sådan tjekker vi det:** Vi tæller trinene, afprøver brugerfladen på mobil, tablet og
computer og måler API'ets svartid med k6. Vi afprøver betalingsflowet med Nets testmiljø
som et separat demoforløb.

### 5. Data og priser

- Appen SKAL registrere betalinger og takeaway-bestillinger med HUB, salgssted,
  gæstetype, betalingsmetode, beløb og tidspunkt. Ukendte oplysninger i importerede
  data registreres som ukendte.

- Priser SKAL altid beregnes på serveren ud fra den bekræftede gæstetype og MÅ IKKE beregnes ud
  fra en værdi, klienten sender.
- Tidsstempler SKAL gemmes i UTC og vises i dansk tid.
- Datakilde (App eller Historisk import) og teststatus (Testbetaling Ja/Nej) SKAL registreres i
  hvert sit felt.
- Historiske data og appdata MÅ IKKE blandes sammen og SKAL altid kunne skelnes på datakilden.
  En import MÅ IKKE ændre transaktioner fra appen.
- Data SKAL kunne trækkes ud til Tableau uden manuel bearbejdning, fx med en CSV-eksport eller et
  view, der kun kan læses fra. Tableau MÅ IKKE have skriveadgang.
- Tal fra interviewet, fx andelen af ubetalte måltider og antal gæster pr. dag, SKAL angives som
  Madkastellets estimater, hvor de bruges.

**Begrundelse:** Ledelsen skal kunne se køb fordelt på HUB'er, salgssteder og gæstetyper, og det
kræver, at hver registrering har de samme oplysninger. Hvis klienten kan bestemme prisen eller
gæstetypen, kan en gæst betale den interne pris uden at være intern. UTC undgår fejl ved skiftet
mellem sommer- og vintertid, som falder midt i de historiske data. Et selvstændigt felt for kilde
og for testbetaling sikrer, at testbetalinger fra appen aldrig forveksles med det rigtige salg i
de historiske kassedata. Et estimat, der præsenteres som et målt tal, giver et forkert billede af
problemets størrelse.

**Sådan tjekker vi det:** Automatiske tests viser, at en pris eller gæstetype sendt fra klienten
ikke påvirker den pris, der betales, og at en import hverken ændrer eller blandes sammen med data
fra appen. En test viser, at kl. 11.30 dansk tid gemmes som 09.30 UTC i september (sommertid) og
som 10.30 UTC efter skiftet til vintertid den 25. oktober 2026, og at begge vises som kl. 11.30.
Den databasebruger eller det udtræk, Tableau bruger, kan kun læse. Overalt, hvor tal fra
interviewet bruges, står de som Madkastellets estimater.

### 6. Tableau og måling før og efter

- Tableau-dashboardet SKAL gøre det muligt at sammenligne det registrerede frokostsalg på tværs
  af HUB1, HUB2 og HUB3 ud fra Madkastellets kassedata. Det SKAL indeholde fire visninger:
  - **a.** Frokostomsætning inkl. moms pr. HUB i september 2026.
  - **b.** Antal registrerede frokoster pr. HUB i september 2026.
  - **c.** Antal registrerede frokoster pr. måned og pr. HUB i september og oktober 2026.
  - **d.** Kasseaktivitet pr. kvarter og pr. HUB i september 2026 fra kl. 11.00 til 13.59
    (dansk tid).
- Det SKAL fremgå af dashboardet, at HUB1 omfatter Kantinen, Kayīs og Madboderne, mens HUB2 og
  HUB3 hver omfatter én kantine.
- En før/efter-måling af betalingsgraden SKAL bygge på både antal betalte og antal udleverede
  frokoster i sammenlignelige perioder. Kassedata alene kan ikke vise betalingsgraden, fordi et
  måltid, der aldrig bliver slået ind, ikke efterlader spor. En før/efter-måling kræver
  derfor særskilt optælling af udleverede frokoster ved en eventuel pilot.

**Begrundelse:** Dashboardet viser, hvor stort frokostsalget er, hvordan det varierer mellem
HUB'erne, og hvornår der er mest aktivitet ved kasserne. De travleste kvarterer bruges som
scenarier, når vi tester appens betalingsflow under frokosttravlhed (princip 4).

**Sådan tjekker vi det:** Alle fire visninger viser de tre HUB'er og de angivne perioder. Som
stikprøve afstemmes septembertallene med kassedataene; de skal tilsammen vise 25.458 registrerede
frokoster og 813.675,50 kr. i frokostomsætning inkl. moms. Diagrammet over kasseaktivitet viser
12 kvarterer for hver HUB. Hvis appdata tilføjes, tjekker vi, at en betaling kan have både
Kilde = App og Testbetaling = Ja.

### 7. Sikkerhed, roller og betaling

- Adgangen SKAL styres med tre roller:
  - **Gæst:** kan betale og bestille.
  - **Personale:** kan se og opdatere takeaway-bestillinger.
  - **Admin:** kan vedligeholde stamdata og bekræfte gæstetyper.
- En gæst kan angive at være intern, men MÅ IKKE få den interne pris, før gæstetypen er
  bekræftet, fx med en mailadresse fra en lejer, som gæsten har verificeret, eller af admin.
  Indtil da er gæsten ekstern. Gæstetypen MÅ IKKE kunne vælges ved et køb.
- Manglende eller ugyldigt login SKAL give 401, og en forkert rolle SKAL give 403.
- Alt input SKAL valideres på serveren.
- Secrets MÅ IKKE ligge i git. Repoet har kun en `.env.example`.
- Nets/Nexi API-nøgler SKAL opbevares sikkert i miljøkonfiguration og MÅ IKKE indgå i kildekode,
  git eller logs.
- Logs MÅ IKKE indeholde adgangskoder, tokens eller andre følsomme oplysninger.
- Betaling med testkort gennem Nets/Nexi testmiljø SKAL vises tydeligt som "Testbetaling".
  FakePaymentGateway-betalinger SKAL vises tydeligt som simulerede og MÅ IKKE kunne forveksles
  med Nets-testbetalinger. Der MÅ IKKE bruges rigtige penge under eksamensprojektet.
- Vores egen server MÅ IKKE håndtere kortdata, kun tokens og betalingsstatus fra gatewayen.
- Arkitekturen SKAL kunne understøtte senere aktivering af Apple Pay og MobilePay, når
  betalingsudbyderen understøtter dem, og virksomhedens aftaler tillader det. Planen SKAL angive,
  hvad der testes i Nets testmiljø, hvad der eventuelt simuleres, og hvad der er udskudt.

**Begrundelse:** Prisforskellen mellem interne og eksterne gæster bliver et nyt sted at snyde,
hvis gæsten selv kan vælge sin gæstetype, eller hvis en mailadresse kan bruges uden at være
verificeret. Rollerne begrænser, hvad en konto kan bruges til. Kortdata indtastes hos
Nets. Testmiljøet gør det muligt at demonstrere betalingen med testdata.

**Sådan tjekker vi det:** Automatiske tests viser 401 og 403 for de beskyttede endpoints, at en
gæst, der ikke er bekræftet som intern, får den eksterne pris, og at en gæst hverken kan ændre
sin gæstetype eller prisen. Før aflevering tjekker vi, at `.env` står i `.gitignore`, og at
git-historikken ikke indeholder secrets eller API-nøgler. Vi gennemgår logs fra et testforløb for
adgangskoder, tokens, API-nøgler og andre følsomme oplysninger. Brugerfladen og registreringerne
skelner mellem Nets-testbetalinger og simulerede betalinger. Planen dokumenterer testkort,
FakePaymentGateway samt status for kort, Apple Pay og MobilePay.

### 8. Lagdelt arkitektur med en dokumenteret kontrakt

- Løsningen SKAL have tre lag: frontend, et REST API og en database. Al forretningslogik SKAL
  ligge i backenden, og frontenden MÅ IKKE have direkte adgang til databasen.
- API'et SKAL bruge JSON og ensartede HTTP-statuskoder og fejlformater.
- API'et SKAL være dokumenteret med OpenAPI, som beskriver endpoints, request bodies, responses,
  autentifikation og fejlsituationer, og det SKAL kunne afprøves i Swagger UI. Dokumentationen er
  kontrakten mellem frontend og backend.
- Systemet SKAL være delt op i selvstændige moduler med klare grænser: brugere, HUB'er og
  salgssteder, produkter og priser, betalinger, takeaway og dataimport.
- API'et SKAL have endpoints til de centrale data (brugere, HUB'er, salgssteder, produkter,
  priser, betalinger og bestillinger), så senere faser kan bygges på API'et uden at ændre
  databasen direkte.
- Takeaway SKAL bruge den samme betaling som kantinen og MÅ IKKE have sin egen
  betalingsløsning.
- Betalingsgatewayen og Madkastellets kassesystem SKAL ligge bag hvert sit adapter-interface.
  Kassesystemet bruges i denne version kun gennem import af eksportfiler, men interfacet SKAL
  gøre det muligt at tilføje en live-integration senere.
- Fase 3 SKAL kunne tilføjes uden at ændre kernen.

**Begrundelse:** En dokumenteret kontrakt gør det muligt at udvikle frontend og backend
sideløbende og at teste API'et uden frontenden. Når al forretningslogik ligger i backenden, kan
reglerne om betaling, pris og bestilling ikke omgås fra klienten. Adapter-interfaces gør det
muligt at skifte betalingsgateway eller tilføje en live-integration med kassesystemet uden at
ændre forretningslogikken, og endpoints til de centrale data gør, at senere faser kan bygges
uden at gå uden om API'et.

**Sådan tjekker vi det:** Swagger UI viser alle endpoints med request bodies, responses,
autentifikation og fejlsituationer, og de kan afprøves i Swagger UI og i Insomnia. Frontenden har
ingen forbindelsesoplysninger til databasen. Ved review tjekker vi, at nye eller ændrede endpoints
er opdateret i OpenAPI-dokumentationen i den samme pull request. I de automatiske tests er
betalingsgatewayen erstattet af en test-adapter, hvilket viser, at den ligger bag et interface.
Planen viser, hvordan fase 3 kan tilføjes som nye moduler uden at ændre kernen.

### 9. Dataintegritet

- Databasen SKAL være normaliseret og BØR følge 3. normalform. Alle tabeller SKAL have en
  primærnøgle, og relationer SKAL håndhæves med foreign keys.
- HUB og salgssted SKAL være separate entiteter.
- Hver betaling fra appen SKAL gemmes som en selvstændig transaktion med reference til bruger,
  HUB, salgssted og tidspunkt.
- Sammenhørende opdateringer af betalinger og bestillinger SKAL ske i databasetransaktioner, så
  data altid er konsistente.
- Beløb SKAL gemmes som heltal i øre.
- Ændringer af skemaet SKAL ske med migrationer, der er versioneret i git.

**Begrundelse:** Betalingskontrollen er kun så pålidelig som de data, den bygger på. Foreign keys
og databasetransaktioner forhindrer fx en betalt bestilling uden en bekræftet betaling eller en betaling, der kun
er halvt gemt. Heltal i øre undgår afrundingsfejl med decimaltal. Versionerede migrationer gør,
at den samme database kan genskabes fra en frisk kopi af repoet (princip 10).

**Sådan tjekker vi det:** Migrationerne opretter hele skemaet i en tom database ved opstart.
Datamodellen i planen viser primærnøgler, foreign keys og separate tabeller for HUB og
salgssted, og afvigelser fra 3. normalform er begrundet. Alle beløbskolonner er heltal. En
automatisk test viser, at en fejl under bekræftelsen af en betalt bestilling ruller hele ændringen tilbage.

### 10. Robust drift og opstart med én kommando

- Hele løsningen SKAL kunne startes med `docker compose up --build` fra en frisk kopi af repoet
  uden andre manuelle trin end at oprette `.env` ud fra `.env.example`.
- Compose SKAL starte webfrontend (PWA), API og database, og alle services SKAL have
  healthchecks.
- Swagger UI SKAL være tilgængelig, når løsningen kører.
- Udvikling, test og produktion SKAL konfigureres hver for sig med miljøvariabler.
- API'et SKAL have timeouts, så en gateway eller database, der ikke svarer, aldrig giver en
  ugyldig betaling.
- Kritiske fejl SKAL logges med tidspunkt og en reference til transaktionen.
- Ved opstart SKAL der indlæses testdata med HUB1–3, alle salgssteder, produkter med priser,
  testbrugere for hver rolle og gæstetype.
- README SKAL beskrive opstarten, demoopsætningen på iPhone, importen af historiske data og et
  demoforløb.
- Demoopsætningen SKAL være afprøvet på det netværk og de enheder, der bruges til fremvisningen,
  i god tid før aflevering.

**Begrundelse:** Alle i gruppen og dem, der bedømmer projektet, skal kunne starte løsningen uden
særlig viden, og fremvisningen må ikke afhænge af én bestemt computer. Healthchecks og timeouts
gør fejl synlige i stedet for at give halve eller ugyldige betalinger. iPhone-demoen afhænger
af, at telefonen kan nå API'et over netværket, så den skal afprøves under de samme forhold som
ved fremvisningen.

**Sådan tjekker vi det:** Før aflevering kloner vi repoet til en tom mappe uden eksisterende
Docker-volumes, opretter `.env` ud fra `.env.example` og kører `docker compose up --build`. Alle
services bliver healthy, Swagger UI kan åbnes, og testdataene er indlæst. En automatisk test,
hvor gatewayen eller databasen ikke svarer, viser, at der ikke opstår en ugyldig betaling. Vi
gennemfører demoforløbet fra README på det netværk og de enheder, der bruges ved fremvisningen.

### 11. Test dokumenterer prototypens vigtigste regler

- Automatiske tests SKAL dække:
  - en testbetaling, der først vises som betalt efter verificering hos Nets via betalingsadapteren
  - afventende, afviste og annullerede betalinger
  - manglende svar fra betalingsgatewayen
  - gentagne og samtidige bekræftelser, der gemmer én betalingsbekræftelse og højst én betalt takeaway-bestilling
  - testkortbetaling gennem Nets/Nexi testmiljø samt tydelig adskillelse fra FakePaymentGateway
    i automatiske tests og offline demonstration
  - intern og ekstern pris samt forsøg på at sende en anden pris eller gæstetype fra klienten
  - 401 og 403 og de øvrige fejlkoder i API'et
  - import og tydelig adskillelse mellem historiske data og appens testdata
- En belastningstest SKAL vise, at API'ets krav i princip 4 er opfyldt.
- Gruppen SKAL gennemføre et demo-flow mod Nets testmiljø og dokumentere resultatet.
- Dokumentationen SKAL vise testkortforløbet gennem Nets/Nexi og de separate forløb med
  FakePaymentGateway; betalinger med rigtige penge MÅ IKKE forekomme.
- Testene SKAL bestå, før der merges til main.

**Begrundelse:** Testene dokumenterer de vigtigste betalingsregler under normale forhold
og ved fejl. Demoforløbet afprøver integrationen med Nets testmiljø.

**Sådan tjekker vi det:** Testrapporten viser resultatet for hvert testpunkt. Testene køres
ved hver pull request til main, manuelt eller i CI, og resultatet fremgår af pull requesten.
Rapporten fra k6 viser belastningen og svartiden (p95).

### 12. Multiplatform og fremtidig distribution

- Frontenden SKAL udvikles med React Native og Expo i en fælles kodebase til web, iOS og Android.
- Webversionen SKAL fungere som PWA og kunne startes med Docker Compose til eksamen og
  demonstration hos virksomheden.
- Arkitekturen SKAL være forberedt til senere distribution gennem Apple App Store og Google Play.
- Platformsspecifik funktionalitet SKAL holdes adskilt fra fælles forretningslogik.
- API-adresser og miljøkonfiguration SKAL kunne konfigureres til de forskellige platforme.
- Autentificeringstokens SKAL håndteres sikkert på hver platform.
- Betalingsintegrationen SKAL understøtte sikker tilbagevenden til appen efter betaling på web,
  iOS og Android.
- Offentliggørelse i appbutikkerne og betaling med rigtige penge ligger uden for
  eksamensprojektets scope.

**Begrundelse:** En fælles kodebase understøtter webdemoen og giver mulighed for senere
mobilapps uden at binde fælles forretningsregler til én platform. Tydelige platformgrænser,
konfigurerbare API-adresser, sikker tokenhåndtering og en sikker tilbagevenden efter betaling
er nødvendige for at holde betalingsflowet sammenhængende på web, iOS og Android. Appbutikker
og betaling med rigtige penge er ikke nødvendige for at demonstrere eksamensprojektet.

**Sådan tjekker vi det:** Planen beskriver, hvordan fælles og platformsspecifik funktionalitet
adskilles, hvordan platformenes API- og miljøkonfiguration håndteres, og hvordan tokens beskyttes.
Vi afprøver PWA'en i Docker Compose og demonstrerer betalingsflowets sikre tilbagevenden på web,
iOS og Android med testbetalinger. En arkitekturgennemgang viser, at senere appbutiksdistribution
kan tilføjes uden at flytte fælles forretningslogik til platformspecifik kode. Projektets scope
og demo indeholder hverken offentliggørelse i appbutikker eller betaling med rigtige penge.

### 13. AI og ejerskab

- De vigtigste prompts SKAL gemmes løbende i `docs/prompts/` med dato, formål, resultat og det,
  vi selv har ændret.
- Gruppen SKAL kunne forklare al koden, også den, der er genereret med AI.
- Spec Kit-filerne (constitution, spec, plan og tasks) SKAL opdateres, hver gang krav eller kode
  ændres, så de altid stemmer overens med løsningen.

**Begrundelse:** Projektet er et eksamensprojekt, hvor gruppen skal kunne redegøre for hele
løsningen. Promptloggen dokumenterer, hvordan AI er brugt, og hvad gruppen selv har bidraget
med. Spec Kit-filerne er kun et godt grundlag for det videre arbejde, også for AI-genereret kode,
hvis de er opdaterede.

**Sådan tjekker vi det:** `docs/prompts/` indeholder de vigtigste prompts med dato, formål,
resultat og egne ændringer. Ved review af en pull request kan forfatteren forklare koden, også
den, der er genereret med AI. Ved review tjekker vi også, at ændrede krav og ændret kode er
afspejlet i spec, plan og tasks.

## Kontekst, problemformulering og afgrænsning

### Kontekst

Madkastellet driver tre kantiner for KLP Ejendomme i HUB1, HUB2 og HUB3 i Ørestad. HUB1 har tre
salgssteder (Kantinen, Kayīs og Madboderne), mens HUB2 og HUB3 hver har én kantine. Der sælges
ca. 25.000 frokoster om måneden på tværs af kantinerne; kassedataene for september 2026 viser
25.458 registrerede frokoster.

Madkastellet vurderer, at 5–10 % af frokosterne ikke bliver betalt (Madkastellets estimat).
Grundårsagen er, at det er nemt at lade være: Betaling og udlevering hænger ikke sammen, og
kontrollen sker kun ved stikprøver, fordi det er for dyrt at sætte kokkene til at kontrollere
betalingen. De ubetalte måltider kan ikke ses i kassedata, fordi et måltid, der aldrig bliver
slået ind, ikke efterlader spor.

Interne gæster (medarbejdere hos lejerne) og eksterne gæster betaler forskellige priser.

Projektet er et eksamensprojekt på 3. semester med aflevering den 16. december 2026.

### Problemformulering

> Hvordan kan Madkastellet digitalisere betaling og betalingskontrol ved frokostserveringen i
> KLP's tre HUB-kantiner, så det bliver nemt for gæsterne at betale og svært at lade være, uden
> at det kræver ekstra personale eller forsinker gæsteflowet i spidsbelastningen, og så ledelsen
> får et datagrundlag, der viser køb fordelt på medarbejdere og gæster?

### Afgrænsning

- **Fase 1, frokostbetaling:** Gæsten opretter en profil, vælger HUB og betaler
  for sit måltid via Nets testmiljø. Ved bekræftet betaling viser appen den digitale
  betalingsskærm. Gruppen demonstrerer købet og fremvisningen af skærmen på en iPhone.
- **Fase 2, takeaway:** Gæsten bestiller og betaler takeaway, vælger et afhentningstidspunkt,
  og køkkenet får en oversigt over betalte bestillinger. Takeaway bruger samme profil og
  betalingsintegration som frokost.
- **Senere udvidelse af betalingskontrollen:** QR-scanning og registrering af den
  faktiske udlevering kan beskrives som en mulig senere udvidelse i TO-BE. De ligger
  uden for eksamensprototypens omfang.
- **Administration:** Administrationen i appen bruges kun til stamdata (HUB'er, salgssteder,
  produkter og priser) og til at bekræfte gæstetyper (princip 7). Rapportering og dashboards
  laves kun i Tableau.
- **Kassesystemer:** Der er ingen live-integration med KLP's eller Madkastellets kassesystemer.
  Historiske kassedata (september og oktober 2026) importeres fra kassesystemets eksportfiler.
- **Fase 3, mødeforplejning og lokalebooking:** Fasen bygges ikke, men arkitekturen og API'et
  SKAL kunne udvides med den (princip 8).

## Teknologiske rammer

- **Frontend:** React Native med Expo. Webversionen bygges som en PWA og køres i Docker.
  Eksamensdemoen og virksomhedsdemoen åbnes i browseren, også på iPhone via en adresse,
  telefonen kan nå.
- **Backend:** Node.js med Express og et REST API, der er dokumenteret med OpenAPI og Swagger UI.
- **Database:** PostgreSQL.
- **Betaling:** Nets testmiljø bag et adapter-interface.
- **API-test:** Insomnia og Swagger UI til manuel test af egne endpoints og fejlkoder. Gatewayen
  testes gennem appens betalingsflow.
- **Belastningstest:** k6, der køres som en container.
- **Drift:** Docker og Docker Compose.
- **Dataanalyse:** Tableau.
- **Udvikling:** Visual Studio Code.
- **Sprog og navngivning:** Dokumentation og brugerflade er på dansk. Navne i kode, API og
  database (fx variabler, endpoints, felter, tabeller, kolonner og enum-værdier) SKAL være på
  engelsk. Danske betegnelser i denne constitution, fx Kilde, App, Historisk import,
  og Testbetaling, er visningsnavne i brugerfladen og i Tableau.

Hvis rammerne skal ændres, kræver det en ændring af constitution.

## Governance

- Constitution går forud for alle andre beslutninger i projektet. Hvis spec, plan, tasks eller
  kode strider mod den, gælder constitution, indtil den er ændret.
- Ændringer, der foreslås til gruppens fælles constitution, SKAL laves med en pull request, som
  mindst ét andet gruppemedlem SKAL godkende. Pull requesten beskriver ændringen, begrundelsen og
  det nye versionsnummer. For den selvstændige implementering på `jazmin-implementation` gælder
  projektets ejers lokale godkendelse kun som arbejdsgrundlag for denne branch og udgør ikke en
  gruppegodkendelse eller en ændring af gruppens fælles vedtagne version.
- Versionsnummeret følger semantisk versionering:
  - **MAJOR:** Et princip eller en ramme fjernes eller defineres om, så tidligere beslutninger
    ikke længere overholder constitution.
  - **MINOR:** Et nyt princip eller afsnit tilføjes, eller vejledningen udvides væsentligt.
  - **PATCH:** Præciseringer, formuleringer og stavefejl, der ikke ændrer betydningen.
- Hver plan SKAL have et afsnit med "Constitution Check", der viser, at planen overholder
  principperne. En plan, der ikke kan overholde en SKAL-regel, kræver en ændring af
  constitution, før den gennemføres.
- Ved review af en pull request tjekker vi, at ændringen overholder constitution.

**Arbejdsgrundlag for jazmin-implementation**: 2.1.0, lokalt godkendt af projektets ejer
2026-12-08 til den selvstændige implementering. Denne lokale godkendelse gælder ikke gruppen
eller gruppens fælles repository.

**Gruppens senest vedtagne version**: 1.0.0 (2026-12-04) | **Versionsforslag opdateret**: 2026-12-08

### Lokal godkendelseshistorik

- **2026-12-08 – Selvstændig implementering på `jazmin-implementation`:** Projektets ejer
  godkendte lokalt version 2.1.0 som arbejdsgrundlag. Godkendelsen omfatter princip 12 om
  multiplatform og de beskrevne præciseringer af betaling, sikkerhed og test. Den er ikke en
  gruppedækkende godkendelse og ændrer ikke gruppens senest vedtagne version 1.0.0.
