<!--
Versionsændring: skabelon uden version → 1.0.0 (første udfyldte version)

Ændrede principper: ingen, da det er første version. Skabelonens fem pladsholdere er erstattet af
12 principper:
  1. Sporbarhed fra observation til kode
  2. Betaling og udlevering hænger sammen
  3. En betaling giver kun én udlevering
  4. Hurtigt og enkelt i frokosttravlheden
  5. Data og priser
  6. Tableau og måling før og efter
  7. Sikkerhed, roller og betaling
  8. Lagdelt arkitektur med en dokumenteret kontrakt
  9. Dataintegritet
  10. Robust drift og opstart med én kommando
  11. Test er beviset for, at løsningen er klar til produktion
  12. AI og ejerskab

Tilføjede afsnit:
  - Indledning med dokumenternes roller (constitution, spec og plan)
  - Kerneprincipper med nøgleord (SKAL, MÅ IKKE, BØR), begrundelse og tjek for hvert princip
  - Kontekst, problemformulering og afgrænsning (skabelonens afsnit 2)
  - Teknologiske rammer inkl. sprog og navngivning (skabelonens afsnit 3)
  - Governance

Fjernede afsnit: ingen.

Præciseringer i forhold til input, som gruppen bør godkende i pull requesten:
  - Princip 7 og afgrænsningen: admin kan også bekræfte gæstetyper, så de to steder ikke
    modsiger hinanden.
  - Princip 7: en mailadresse fra en lejer skal være verificeret af gæsten.
  - Princip 4: spec angiver det højeste antal trin for betaling og bestilling.
  - Princip 3: scanneren viser GUL efter en timeout, som planen fastsætter.
  - Princip 3 og 11: en ukontrolleret udlevering tæller kun én gang, også hvis den sendes igen.
  - Princip 5: oplysninger, der ikke findes ved en scanning, registreres som ukendte.
  - Princip 9: kun betalinger fra appen kræver en reference til en bruger, og databasen BØR
    følge 3. normalform.
  - Princip 10: testdata omfatter en enhedskonto til scanneren.
  - Teknologiske rammer: danske betegnelser som Kilde, Testbetaling og GRØN er visningsnavne.

Opfølgning:
  - Ingen pladsholdere er udskudt, og der er ingen TODO'er.
  - .specify/ ligger uden for git-repoet Eksamen-tredje-semester. Governance kræver pull
    requests, så Spec Kit-filerne bør flyttes ind i repoet.
  - Skabeloner og kommandoer er ikke ændret; de læser constitution, når de køres.
-->

# Madkastellet Kantineplatform Constitution

Denne constitution fastlægger principper, kvalitetskrav og teknologiske rammer for Madkastellet
Kantineplatform, som digitaliserer betaling og betalingskontrol ved frokostserveringen i KLP's tre
HUB-kantiner i Ørestad. Den gælder for al spec, plan, kode, test og dokumentation i projektet.

Constitution beskriver ikke skærme, funktioner eller arkitektur i detaljer:

- Skærme og detaljerede funktioner beskrives i spec med `/speckit.specify`.
- Den detaljerede arkitektur, datamodellen og begrundelserne for valgene beskrives i planen med
  `/speckit.plan`.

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

### 2. Betaling og udlevering hænger sammen

- Systemet SKAL gøre det let at betale og svært at lade være.
- Betalingen SKAL kontrolleres automatisk ved hver udlevering med en QR-scanning og ikke ved
  stikprøver.
- En QR-kode MÅ IKKE udstedes, før betalingsgatewayen har bekræftet betalingen over for
  backenden. En besked fra klienten om, at betalingen er gennemført, er ikke nok.
- En takeaway-bestilling MÅ IKKE sendes til køkkenet, før betalingen er bekræftet.
- En betaling, der fejler eller bliver annulleret, MÅ IKKE give en QR-kode eller en bestilling.
- Hvis gatewayen bekræfter den samme betaling flere gange, SKAL det højst give ét
  udleveringsbevis og højst én takeaway-bestilling.

**Begrundelse:** Madkastellet vurderer, at 5–10 % af frokosterne ikke bliver betalt
(Madkastellets estimat). Grundårsagen er, at betaling og udlevering ikke hænger sammen, og at
kontrollen kun sker ved stikprøver. Når udleveringen kræver et bevis, som kun en bekræftet
betaling kan give, bliver det nemmeste at betale. Kun gatewayens bekræftelse er pålidelig, fordi
en klient kan manipuleres, og da en gateway kan sende den samme bekræftelse flere gange, skal
systemet kunne tåle gentagelser.

**Sådan tjekker vi det:** Automatiske tests (princip 11) viser, at der ikke udstedes en QR-kode,
før gatewayen har bekræftet betalingen, at en afvist eller annulleret betaling hverken giver en
QR-kode eller en bestilling, og at gentagne bekræftelser af den samme betaling kun giver ét
udleveringsbevis og højst én bestilling. Planen viser, hvordan backenden får bekræftelsen direkte
fra gatewayen.

### 3. En betaling giver kun én udlevering

- En bekræftet betaling SKAL kun kunne godkende én udlevering. Det er betalingen og ikke
  QR-koden, der markeres som udleveret, så en ny QR-kode til den samme betaling MÅ IKKE give en
  ekstra udlevering.
- Serveren SKAL afvise ugyldige, udløbne og allerede anvendte QR-koder og sikre, at højst én af
  flere samtidige scanninger af den samme betaling bliver godkendt.
- QR-koden SKAL være signeret og have en kort levetid. Den indeholder kun en sikker reference til
  betalingen og det, signaturen og levetiden kræver, og den MÅ IKKE indeholde personoplysninger.
- En QR-kode SKAL valideres af serveren. Scanneren MÅ IKKE selv godkende en kode.
- Hvis scanneren ikke får svar fra serveren inden for en timeout, som planen fastsætter, SKAL
  den vise GUL og MÅ IKKE vise GRØN.
- Ved GUL SKAL udleveringen automatisk registreres som ukontrolleret på enheden og sendes til
  serveren, når forbindelsen er tilbage, så den tæller med i opgørelsen. Den samme udlevering
  MÅ IKKE tælle mere end én gang, heller ikke hvis den sendes flere gange, eller hvis serveren
  nåede at godkende scanningen, før scanneren gav op.
- Betaling og scanning SKAL kunne spores tilbage til den samme transaktion.

**Begrundelse:** Hvis den samme betaling kan give flere måltider, fx når to personer viser den
samme kode, eller når gæsten henter en ny kode, er hullet bare flyttet fra kassen til buffeten.
Signatur, kort levetid og validering på serveren gør det svært at kopiere eller forfalske en
kode, og personoplysninger hører ikke hjemme i en kode, der vises på en skærm og kan
fotograferes. GUL i stedet for GRØN betyder, at et netværksudfald aldrig får systemet til at
godkende noget, det ikke har kontrolleret, og registreringen gør, at de ukontrollerede
udleveringer stadig kan ses i opgørelsen.

**Sådan tjekker vi det:** Automatiske tests (princip 11) dækker genbrug, udløb, forfalskning,
samtidige scanninger, en ny QR-kode til den samme betaling, scanning uden forbindelse og en
ukontrolleret udlevering, der sendes flere gange. Vi afkoder en QR-kode og tjekker, at den ikke
indeholder personoplysninger. For en udlevering kan vi finde den betaling, den hører til, og
omvendt.

### 4. Hurtigt og enkelt i frokosttravlheden

- Løsningen SKAL kunne bruges i spidsbelastningen ved frokost uden at gøre køen længere eller
  give personalet ekstra arbejde.
- Gæsten SKAL kunne betale og bestille i få trin. Spec SKAL angive det højeste antal trin fra
  åbning af appen til en betalt QR-kode og til en bekræftet takeaway-bestilling.
- Brugerfladen SKAL være på dansk og fungere på mobil, tablet og computer.
- Fejlbeskeder SKAL forklare, hvad der gik galt, og hvad brugeren skal gøre nu.
- Scanneren SKAL tydeligt vise GRØN (godkendt), RØD (afvist, ugyldig, udløbet eller allerede
  brugt) eller GUL (kan ikke valideres) sammen med en kort besked. Scanningen MÅ IKKE kræve, at
  nogen skriver noget ind.
- Fra scanneren har aflæst en kode, til svaret er synligt, SKAL der gå under 2 sekunder (p95).
- Kassedataene viser en spidsbelastning kl. 11.30–11.44 med op til ca. 11 transaktioner i
  minuttet. Belastningstesten SKAL mindst dække det dobbelte.
- Planen SKAL angive, hvor mange samtidige scanninger der testes, og hvordan tiden måles.

**Begrundelse:** Frokostserveringen er samlet i et kort tidsrum. Hvis løsningen gør køen længere
eller giver personalet nye opgaver, bliver den ikke brugt, og så er hullet tilbage. Det var netop
omkostningen ved at sætte kokkene til at kontrollere betalingen, der gjorde, at kontrollen kun
skete ved stikprøver. Farver og korte beskeder kan aflæses hurtigt og på afstand i en travl kø.

**Sådan tjekker vi det:** En belastningstest med k6 på mindst det dobbelte af spidsbelastningen
viser, at svaret på en scanning er synligt på under 2 sekunder (p95), målt som planen beskriver.
Vi tæller trinene i betalings- og bestillingsflowet og sammenligner med det antal, spec angiver.
Vi afprøver brugerfladen og fejlbeskederne på mobil, tablet og computer. Vi sammenligner
udleveringen med BPMN-modellen af den nuværende proces og tjekker, at personalet ikke får nye
opgaver.

### 5. Data og priser

- Appen SKAL registrere betalinger, takeaway-bestillinger og scanninger (godkendt, afvist eller
  ukontrolleret) med HUB, salgssted, gæstetype (intern eller ekstern), betalingsmetode, beløb og
  tidspunkt. En oplysning, der ikke findes, fx betalingsmetoden ved en scanning af en forfalsket
  kode, registreres som ukendt.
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
  måltid, der aldrig bliver slået ind, ikke efterlader spor.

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
- Scannerenheden SKAL logges ind med en enhedskonto, der kun har adgang til at scanne.
- En gæst kan angive at være intern, men MÅ IKKE få den interne pris, før gæstetypen er
  bekræftet, fx med en mailadresse fra en lejer, som gæsten har verificeret, eller af admin.
  Indtil da er gæsten ekstern. Gæstetypen MÅ IKKE kunne vælges ved et køb.
- Manglende eller ugyldigt login SKAL give 401, og en forkert rolle SKAL give 403.
- Alt input SKAL valideres på serveren.
- Secrets MÅ IKKE ligge i git. Repoet har kun en `.env.example`.
- Logs MÅ IKKE indeholde adgangskoder, tokens eller andre følsomme oplysninger.
- Alle betalinger SKAL gennemføres i betalingsgatewayens testmiljø og vises tydeligt som
  "Testbetaling". Der MÅ IKKE bruges rigtige penge.
- Vores egen server MÅ IKKE håndtere kortdata, kun tokens og betalingsstatus fra gatewayen.
- Planen SKAL angive for kort, Apple Pay og MobilePay, hvad der testes i gatewayens testmiljø,
  og hvad der eventuelt simuleres.

**Begrundelse:** Prisforskellen mellem interne og eksterne gæster bliver et nyt sted at snyde,
hvis gæsten selv kan vælge sin gæstetype, eller hvis en mailadresse kan bruges uden at være
verificeret. Rollerne begrænser, hvad en konto kan bruges til; en scannerenhed, der står fremme
ved buffeten, kan fx kun scanne. Når vores server aldrig ser kortdata, ligger ansvaret for
kortsikkerheden (PCI DSS) hos gatewayen. Testmiljøet gør det muligt at vise et rigtigt
betalingsflow, uden at nogen bliver trukket penge.

**Sådan tjekker vi det:** Automatiske tests viser 401 og 403 for de beskyttede endpoints, at en
gæst, der ikke er bekræftet som intern, får den eksterne pris, og at en gæst hverken kan ændre
sin gæstetype eller prisen. Før aflevering tjekker vi, at `.env` står i `.gitignore`, og at
git-historikken ikke indeholder secrets. Vi gennemgår logs fra et testforløb for adgangskoder,
tokens og andre følsomme oplysninger. Alle betalinger fra appen har Testbetaling = Ja, og
brugerfladen viser "Testbetaling". Planen har en oversigt over, hvad der testes i testmiljøet, og
hvad der simuleres for kort, Apple Pay og MobilePay.

### 8. Lagdelt arkitektur med en dokumenteret kontrakt

- Løsningen SKAL have tre lag: frontend, et REST API og en database. Al forretningslogik SKAL
  ligge i backenden, og frontenden MÅ IKKE have direkte adgang til databasen.
- API'et SKAL bruge JSON og ensartede HTTP-statuskoder og fejlformater.
- API'et SKAL være dokumenteret med OpenAPI, som beskriver endpoints, request bodies, responses,
  autentifikation og fejlsituationer, og det SKAL kunne afprøves i Swagger UI. Dokumentationen er
  kontrakten mellem frontend og backend.
- Systemet SKAL være delt op i selvstændige moduler med klare grænser: brugere, HUB'er og
  salgssteder, produkter og priser, betalinger, QR og scanning, takeaway og dataimport.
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
reglerne om betaling, pris og udlevering ikke omgås fra klienten. Adapter-interfaces gør det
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
- Betalinger, QR-koder, udleveringer og bestillinger SKAL ændres i databasetransaktioner, så
  data altid er konsistente.
- Beløb SKAL gemmes som heltal i øre.
- Ændringer af skemaet SKAL ske med migrationer, der er versioneret i git.

**Begrundelse:** Betalingskontrollen er kun så pålidelig som de data, den bygger på. Foreign keys
og databasetransaktioner forhindrer fx en udlevering uden en betaling eller en betaling, der kun
er halvt gemt. Heltal i øre undgår afrundingsfejl med decimaltal. Versionerede migrationer gør,
at den samme database kan genskabes fra en frisk kopi af repoet (princip 10).

**Sådan tjekker vi det:** Migrationerne opretter hele skemaet i en tom database ved opstart.
Datamodellen i planen viser primærnøgler, foreign keys og separate tabeller for HUB og
salgssted, og afvigelser fra 3. normalform er begrundet. Alle beløbskolonner er heltal. En
automatisk test viser, at en fejl midt i en udlevering ruller hele ændringen tilbage.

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
  testbrugere for hver rolle og gæstetype og en enhedskonto til scanneren.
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

### 11. Test er beviset for, at løsningen er klar til produktion

- De vigtigste forretningsregler SKAL have automatiske tests, også for fejl og misbrug. Testene
  SKAL mindst dække:
  - en QR-kode, der bruges to gange, er udløbet eller er forfalsket
  - to samtidige scanninger af samme kode, hvor højst én godkendes
  - en ny QR-kode til samme betaling, som ikke giver en ekstra udlevering
  - gentagne betalingsbekræftelser, som kun giver ét udleveringsbevis og højst én
    takeaway-bestilling
  - en afvist eller annulleret betaling, som hverken giver en QR-kode eller en bestilling
  - en gæst, der ikke er bekræftet som intern, og som derfor får den eksterne pris
  - en gæst, der forsøger at ændre sin gæstetype eller prisen
  - en scanning uden forbindelse, som vises GUL og registreres som ukontrolleret
  - en ukontrolleret udlevering, der sendes flere gange, men kun tæller én gang
  - 401 og 403 og de øvrige fejlkoder i API'et
  - en import, som ikke blandes sammen med data fra appen
- En belastningstest SKAL vise, at princip 4 er opfyldt.
- Testene SKAL bestå, før der merges til main.

**Begrundelse:** Reglerne om betaling og udlevering er projektets kerne, og fejlene opstår netop i
kanttilfældene: gentagelser, samtidighed, misbrug og manglende forbindelse. De kan ikke afprøves
pålideligt i hånden, så de automatiske tests er beviset for, at reglerne holder.

**Sådan tjekker vi det:** Testrapporten viser, at hvert punkt på listen har mindst én test, og at
alle tests består. Testene køres ved hver pull request til main, manuelt eller i CI, og
resultatet fremgår af pull requesten. Rapporten fra k6 viser belastningen og svartiden (p95).

### 12. AI og ejerskab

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

- **Fase 1, betaling og betalingskontrol:** Gæsten opretter en profil, vælger en standard-HUB og
  betaler direkte for sit måltid med kort, Apple Pay eller MobilePay. Appen har ingen saldo eller
  wallet. Efter betalingen får gæsten en QR-kode, som scannes på en scannerenhed (en tablet eller
  telefon med appens scannerfunktion) ved buffetens indgang. Vi bruger ikke dedikeret
  scannerhardware.
- **Fase 2, takeaway:** Gæsten bestiller og betaler takeaway og vælger et afhentningstidspunkt,
  og køkkenet får en oversigt over bestillingerne. Takeaway bruger den samme profil, betaling og
  QR-kode som kantinen.
- **Administration:** Administrationen i appen bruges kun til stamdata (HUB'er, salgssteder,
  produkter og priser) og til at bekræfte gæstetyper (princip 7). Rapportering og dashboards
  laves kun i Tableau.
- **Kassesystemer:** Der er ingen live-integration med KLP's eller Madkastellets kassesystemer.
  Historiske kassedata (september og oktober 2026) importeres fra kassesystemets eksportfiler.
- **Fase 3, mødeforplejning og lokalebooking:** Fasen bygges ikke, men arkitekturen og API'et
  SKAL kunne udvides med den (princip 8).

## Teknologiske rammer

- **Frontend:** React Native med Expo. Én kodebase bruges både til web, som en PWA, og til
  iPhone. Webversionen køres i Docker og åbnes på localhost. iPhone-demoen køres i Expo Go, og
  scanneren bruger enhedens kamera direkte.
- **Backend:** Node.js med Express og et REST API, der er dokumenteret med OpenAPI og Swagger UI.
- **Database:** PostgreSQL.
- **Betaling:** Betalingsgatewayens testmiljø bag et adapter-interface.
- **API-test:** Insomnia og Swagger UI til manuel test af egne endpoints og fejlkoder. Gatewayen
  testes gennem appens betalingsflow.
- **Belastningstest:** k6, der køres som en container.
- **Drift:** Docker og Docker Compose.
- **Dataanalyse:** Tableau.
- **Udvikling:** Visual Studio Code.
- **Sprog og navngivning:** Dokumentation og brugerflade er på dansk. Navne i kode, API og
  database (fx variabler, endpoints, felter, tabeller, kolonner og enum-værdier) SKAL være på
  engelsk. Danske betegnelser i denne constitution, fx Kilde, App, Historisk import,
  Testbetaling, GRØN, RØD og GUL, er visningsnavne i brugerfladen og i Tableau.

Hvis rammerne skal ændres, kræver det en ændring af constitution.

## Governance

- Constitution går forud for alle andre beslutninger i projektet. Hvis spec, plan, tasks eller
  kode strider mod den, gælder constitution, indtil den er ændret.
- Ændringer af constitution SKAL laves med en pull request, som mindst ét andet gruppemedlem
  SKAL godkende. Pull requesten beskriver ændringen, begrundelsen og det nye versionsnummer.
- Versionsnummeret følger semantisk versionering:
  - **MAJOR:** Et princip eller en ramme fjernes eller defineres om, så tidligere beslutninger
    ikke længere overholder constitution.
  - **MINOR:** Et nyt princip eller afsnit tilføjes, eller vejledningen udvides væsentligt.
  - **PATCH:** Præciseringer, formuleringer og stavefejl, der ikke ændrer betydningen.
- Hver plan SKAL have et afsnit med "Constitution Check", der viser, at planen overholder
  principperne. En plan, der ikke kan overholde en SKAL-regel, kræver en ændring af
  constitution, før den gennemføres.
- Ved review af en pull request tjekker vi, at ændringen overholder constitution.

**Version**: 1.0.0 | **Vedtaget**: 2026-12-04 | **Senest ændret**: 2026-12-04
