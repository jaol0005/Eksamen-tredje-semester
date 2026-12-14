# Prompt: Constitution for Madkastellet Kantineplatform

- **Dato:** 2026-12-04
- **Værktøj:** Claude Code (Claude Opus 5.5) med Spec Kit 1.0.13, kommandoen `/speckit-constitution`
- **Formål:** At skrive projektets constitution med principper, kvalitetskrav, teknologiske rammer
  og governance, som spec, plan og kode skal overholde.

## Resultat

`.specify/memory/constitution.md`, version 1.0.0 (vedtaget 2026-12-04). Den har 12 principper
med regler (SKAL / MÅ IKKE / BØR), begrundelse og tjek samt afsnit om kontekst,
problemformulering, afgrænsning, teknologiske rammer og governance.

AI'en tilføjede disse præciseringer, som ikke stod i prompten:

- Admin kan også bekræfte gæstetyper, fordi afgrænsningen og princip 7 modsagde hinanden.
- En mailadresse fra en lejer skal være verificeret af gæsten (princip 7).
- Spec angiver det højeste antal trin for betaling og bestilling (princip 4).
- Scanneren viser GUL efter en timeout, som planen fastsætter, og en ukontrolleret udlevering
  tæller kun én gang (princip 3 og 11).
- Kun betalinger fra appen skal pege på en bruger, og databasen BØR følge 3. normalform
  (princip 9).
- Testdata omfatter en enhedskonto til scanneren (princip 10).
- Danske betegnelser som Kilde, Testbetaling og GRØN er visningsnavne; navne i kode, API og
  database er engelske.
- Et tjek af tidsstempler omkring skiftet til vintertid den 25. oktober 2026 (princip 5).

Åbne spørgsmål fra AI'en:

- Er "ca. 11 transaktioner i minuttet" i spidsbelastningen pr. HUB eller samlet (princip 4)?
- Problemformuleringen nævner køb fordelt på medarbejdere og gæster, men ingen af de fire
  Tableau-visninger viser gæstetype (princip 6).

## Det, vi selv har ændret

_Skriv her, hvad I har rettet i AI'ens udkast af constitution. Har I ikke rettet noget, så skriv
det._

## Prompt

```text
/speckit-constitution Skriv constitution for projektet "Madkastellet Kantineplatform". Skriv den på dansk, men brug engelske navne i kode, API og database. Formulér hvert princip med SKAL/BØR, og giv det en kort begrundelse og en beskrivelse af, hvordan vi tjekker, at det er opfyldt. Constitution beskriver principper, kvalitetskrav og teknologiske rammer. Skærme og detaljerede funktioner beskrives med /speckit.specify, og den detaljerede arkitektur, datamodel og begrundelserne for valgene beskrives med /speckit.plan.

KONTEKST
Madkastellet driver tre kantiner for KLP Ejendomme i HUB1, HUB2 og HUB3 i Ørestad. HUB1 har tre salgssteder (Kantinen, Kayīs og Madboderne), mens HUB2 og HUB3 hver har én kantine. Der sælges ca. 25.000 frokoster om måneden på tværs af kantinerne. Madkastellet vurderer, at 5–10 % af frokosterne ikke bliver betalt. Grundårsagen er, at det er nemt at lade være: Betaling og udlevering hænger ikke sammen, og kontrollen sker kun ved stikprøver, fordi det er for dyrt at sætte kokkene til at kontrollere betalingen. De ubetalte måltider kan ikke ses i kassedata, fordi et måltid, der aldrig bliver slået ind, ikke efterlader spor. Interne gæster (medarbejdere hos lejerne) og eksterne gæster betaler forskellige priser. Projektet er et eksamensprojekt på 3. semester med aflevering den 16. december 2026.

PROBLEMFORMULERING
Hvordan kan Madkastellet digitalisere betaling og betalingskontrol ved frokostserveringen i KLP's tre HUB-kantiner, så det bliver nemt for gæsterne at betale og svært at lade være, uden at det kræver ekstra personale eller forsinker gæsteflowet i spidsbelastningen, og så ledelsen får et datagrundlag, der viser køb fordelt på medarbejdere og gæster?

AFGRÆNSNING
- Fase 1, betaling og betalingskontrol: Gæsten opretter en profil, vælger en standard-HUB og betaler direkte for sit måltid med kort, Apple Pay eller MobilePay. Appen har ingen saldo eller wallet. Efter betalingen får gæsten en QR-kode, som scannes på en scannerenhed (en tablet eller telefon med appens scannerfunktion) ved buffetens indgang. Vi bruger ikke dedikeret scannerhardware.
- Fase 2, takeaway: Gæsten bestiller og betaler takeaway og vælger et afhentningstidspunkt, og køkkenet får en oversigt over bestillingerne. Takeaway bruger den samme profil, betaling og QR-kode som kantinen.
- Administrationen i appen bruges kun til stamdata: HUB'er, salgssteder, produkter og priser. Rapportering og dashboards laves kun i Tableau.
- Der er ingen live-integration med KLP's eller Madkastellets kassesystemer. Historiske kassedata (september og oktober 2026) importeres fra kassesystemets eksportfiler.
- Fase 3 (mødeforplejning og lokalebooking) bygges ikke, men arkitekturen og API'et skal kunne udvides med den.

PRINCIPPER

1. Sporbarhed fra observation til kode
Hver funktion i spec SKAL kunne føres tilbage til problemformuleringen eller til et touchpoint, en pain eller et ønske fra brugerrejsen, interviewet, BPMN-modellen eller gap-analysen. Det gælder også takeaway, hvor værdien ifølge interviewet ligger i bestilling og planlægning og ikke i betalingskontrol. En funktion, der ikke løser et dokumenteret problem for ledelsen, personalet eller gæsterne, bygges ikke. Det tjekker vi med en henvisning til kilden ved hver funktion i spec.

2. Betaling og udlevering hænger sammen
Systemet SKAL gøre det let at betale og svært at lade være. Betalingen kontrolleres automatisk ved hver udlevering med en QR-scanning og ikke ved stikprøver. En QR-kode udstedes først, når betalingsgatewayen har bekræftet betalingen over for backenden. En takeaway-bestilling sendes først til køkkenet, når betalingen er bekræftet. Hvis en betaling fejler eller bliver annulleret, udstedes der ingen QR-kode, og der oprettes ingen bestilling. Hvis gatewayen bekræfter den samme betaling flere gange, SKAL det højst give ét udleveringsbevis og højst én takeaway-bestilling.

3. En betaling giver kun én udlevering
En bekræftet betaling SKAL kun kunne godkende én udlevering. Serveren SKAL afvise ugyldige, udløbne og allerede anvendte QR-koder og sikre, at højst én samtidig scanning godkendes. Hvis der udstedes en ny QR-kode til den samme betaling, må det aldrig give en ekstra udlevering; det er betalingen og ikke QR-koden, der markeres som udleveret. QR-koden er signeret, har en kort levetid og indeholder kun en sikker reference til betalingen og ingen personoplysninger. Kun serveren må validere en kode. Hvis scanneren ikke kan få svar fra serveren, viser den GUL og aldrig GRØN. Udleveringen registreres så automatisk som ukontrolleret på enheden og sendes til serveren, når forbindelsen er tilbage, så den tæller med i opgørelsen. Betaling og scanning skal kunne spores tilbage til samme transaktion.

4. Hurtigt og enkelt i frokosttravlheden
Løsningen SKAL kunne bruges i spidsbelastningen ved frokost uden at gøre køen længere eller give personalet ekstra arbejde. Det skal tage gæsten få trin at betale og bestille. Brugerfladen er på dansk og fungerer på mobil, tablet og computer. Fejlbeskeder forklarer, hvad der gik galt, og hvad brugeren skal gøre nu. Scanneren viser tydeligt GRØN (godkendt), RØD (afvist, ugyldig, udløbet eller allerede brugt) eller GUL (kan ikke valideres) sammen med en kort besked, og ingen skal skrive noget ind. Fra scanneren har aflæst en kode, til svaret er synligt, SKAL der gå under 2 sekunder (p95). Kassedataene viser en spidsbelastning kl. 11.30–11.44 med op til ca. 11 transaktioner i minuttet. Belastningstesten SKAL mindst dække det dobbelte. Planen SKAL angive, hvor mange samtidige scanninger der testes, og hvordan tiden måles.

5. Data og priser
Appen SKAL registrere betalinger, takeaway-bestillinger og scanninger (godkendt, afvist eller ukontrolleret) med HUB, salgssted, gæstetype (intern eller ekstern), betalingsmetode, beløb og tidspunkt. Priser beregnes altid på serveren ud fra den bekræftede gæstetype og aldrig ud fra en værdi, klienten sender. Tidsstempler gemmes i UTC og vises i dansk tid. Datakilde (App eller Historisk import) og teststatus (Testbetaling Ja/Nej) registreres i hvert sit felt. Historiske data og appdata må aldrig blandes sammen, og en import må aldrig ændre transaktioner fra appen. Data SKAL kunne trækkes ud til Tableau uden manuel bearbejdning, fx med en CSV-eksport eller et view, der kun kan læses fra. Tableau må aldrig have skriveadgang. Tal fra interviewet, fx andelen af ubetalte måltider og antal gæster pr. dag, SKAL angives som virksomhedens estimater, hvor de bruges.

6. Tableau og måling før og efter
Tableau-dashboardet SKAL gøre det muligt at sammenligne det registrerede frokostsalg på tværs af HUB1, HUB2 og HUB3 ud fra Madkastellets kassedata. Det SKAL indeholde fire visninger:
  a. Frokostomsætning inkl. moms pr. HUB i september 2026.
  b. Antal registrerede frokoster pr. HUB i september 2026.
  c. Antal registrerede frokoster pr. måned og pr. HUB i september og oktober 2026.
  d. Kasseaktivitet pr. kvarter og pr. HUB i september 2026 fra kl. 11.00 til 13.59.
Det SKAL fremgå, at HUB1 omfatter Kantinen, Kayīs og Madboderne, mens HUB2 og HUB3 hver omfatter én kantine. En før/efter-måling af betalingsgraden kræver både antal betalte og antal udleverede frokoster i sammenlignelige perioder.
Begrundelse: Dashboardet viser, hvor stort frokostsalget er, hvordan det varierer mellem HUB'erne, og hvornår der er mest aktivitet ved kasserne. De travleste kvarterer bruges som scenarier, når vi tester appens betalingsflow under frokosttravlhed (princip 4).
Sådan tjekker vi det: Alle fire visninger viser de tre HUB'er og de angivne perioder. Som stikprøve afstemmes septembertallene med kassedataene; de skal tilsammen vise 25.458 registrerede frokoster og 813.675,50 kr. i frokostomsætning inkl. moms. Diagrammet over kasseaktivitet viser 12 kvarterer for hver HUB. Hvis appdata tilføjes, tjekker vi, at en betaling kan have både Kilde = App og Testbetaling = Ja.

7. Sikkerhed, roller og betaling
Adgangen SKAL styres med tre roller: gæst, personale og admin. Gæster kan betale og bestille. Personalet kan se og opdatere takeaway-bestillinger. Admin kan vedligeholde stamdata. Scannerenheden logges ind med en enhedskonto, der kun har adgang til at scanne. En gæst kan angive at være intern, men får først den interne pris, når gæstetypen er bekræftet, fx med en mailadresse fra en lejer eller af admin. Indtil da er gæsten ekstern. Gæstetypen kan aldrig vælges ved et køb. Manglende eller ugyldigt login giver 401, og en forkert rolle giver 403. Alt input valideres på serveren. Secrets ligger aldrig i git; repoet har kun en .env.example. Logs må ikke indeholde adgangskoder, tokens eller andre følsomme oplysninger. Alle betalinger gennemføres i betalingsgatewayens testmiljø og vises tydeligt som "Testbetaling". Vi bruger aldrig rigtige penge, og vores egen server håndterer aldrig kortdata, kun tokens og betalingsstatus fra gatewayen. Planen SKAL angive for kort, Apple Pay og MobilePay, hvad der testes i gatewayens testmiljø, og hvad der eventuelt simuleres.

8. Lagdelt arkitektur med en dokumenteret kontrakt
Løsningen SKAL have tre lag: frontend, et REST API og en database. Al forretningslogik ligger i backenden. Frontenden har aldrig direkte adgang til databasen. API'et bruger JSON og ensartede HTTP-statuskoder og fejlformater. Det er dokumenteret med OpenAPI, som beskriver endpoints, request bodies, responses, autentifikation og fejlsituationer, og det kan afprøves i Swagger UI. Dokumentationen er kontrakten mellem frontend og backend. Systemet er delt op i selvstændige moduler med klare grænser: brugere, HUB'er og salgssteder, produkter og priser, betalinger, QR og scanning, takeaway og dataimport. API'et SKAL have endpoints til de centrale data (brugere, HUB'er, salgssteder, produkter, priser, betalinger og bestillinger), så senere faser kan bygges på API'et uden at ændre databasen direkte. Takeaway har ikke sin egen betalingsløsning. Betalingsgatewayen og Madkastellets kassesystem ligger bag hvert sit adapter-interface. Kassesystemet bruges i denne version kun gennem import af eksportfiler, men interfacet gør det muligt at tilføje en live-integration senere. Fase 3 skal kunne tilføjes uden at ændre kernen.

9. Dataintegritet
Databasen SKAL være normaliseret, og alle tabeller har en primærnøgle. Relationer håndhæves med foreign keys. HUB og salgssted er separate entiteter. Hver betaling gemmes som en selvstændig transaktion med reference til bruger, HUB, salgssted og tidspunkt. Betalinger, QR-koder, udleveringer og bestillinger ændres i databasetransaktioner, så data altid er konsistente. Beløb gemmes som heltal i øre. Ændringer af skemaet sker med migrationer, der er versioneret i git.

10. Robust drift og opstart med én kommando
Hele løsningen SKAL kunne startes med "docker compose up --build" fra en frisk kopi af repoet, uden manuelle trin ud over at oprette .env ud fra .env.example. Compose starter webfrontend (PWA), API og database, og alle services har healthchecks. Swagger UI er tilgængelig, når løsningen kører. Udvikling, test og produktion konfigureres hver for sig med miljøvariabler. API'et har timeouts, så en gateway eller database, der ikke svarer, aldrig giver en ugyldig betaling. Kritiske fejl logges med tidspunkt og en reference til transaktionen. Ved opstart indlæses testdata med HUB1–3, alle salgssteder, produkter med priser og testbrugere for hver rolle og gæstetype. README beskriver opstarten, demoopsætningen på iPhone, importen af historiske data og et demoforløb. Demoopsætningen SKAL være afprøvet på det netværk og de enheder, der bruges til fremvisningen, i god tid før aflevering.

11. Test er beviset for, at løsningen er klar til produktion
De vigtigste forretningsregler SKAL have automatiske tests, også for fejl og misbrug: en QR-kode, der bruges to gange, er udløbet eller er forfalsket; to samtidige scanninger af samme kode, hvor højst én godkendes; en ny QR-kode til samme betaling, som ikke giver en ekstra udlevering; gentagne betalingsbekræftelser, som kun giver ét udleveringsbevis og højst én takeaway-bestilling; en afvist eller annulleret betaling, som hverken giver en QR-kode eller en bestilling; en gæst, der ikke er bekræftet som intern, og som derfor får den eksterne pris; en gæst, der forsøger at ændre sin gæstetype eller prisen; en scanning uden forbindelse, som vises GUL og registreres som ukontrolleret; 401 og 403 og de øvrige fejlkoder i API'et; og en import, der ikke må blandes sammen med data fra appen. En belastningstest skal vise, at princip 4 er opfyldt. Testene skal bestå, før der merges til main.

12. AI og ejerskab
De vigtigste prompts gemmes løbende i docs/prompts/ med dato, formål, resultat og det, vi selv har ændret. Gruppen skal kunne forklare al koden, også den, der er genereret med AI. Spec kit-filerne opdateres, hver gang krav eller kode ændres.

TEKNOLOGISKE RAMMER
- Frontend: React Native med Expo. Én kodebase bruges både til web, som en PWA, og til iPhone. Webversionen køres i Docker og åbnes på localhost. iPhone-demoen køres i Expo Go, og scanneren bruger enhedens kamera direkte.
- Backend: Node.js med Express og et REST API, der er dokumenteret med OpenAPI og Swagger UI.
- API-test: Insomnia og Swagger UI til manuel test af egne endpoints og fejlkoder. Gatewayen testes gennem appens betalingsflow.
- Belastningstest: k6, der køres som en container.
- Database: PostgreSQL.
- Betaling: betalingsgatewayens testmiljø bag et adapter-interface.
- Drift: Docker og Docker Compose.
- Dataanalyse: Tableau.
- Udvikling: Visual Studio Code.
Hvis rammerne skal ændres, kræver det en ændring af constitution.

GOVERNANCE
Constitution går forud for alle andre beslutninger i projektet. Ændringer laves med en pull request, som mindst ét andet gruppemedlem skal godkende, og versionsnummeret følger semantisk versionering. Hver plan skal have et afsnit med "Constitution Check", der viser, at planen overholder principperne. Version 1.0.0, vedtaget 2026-12-04.
```
