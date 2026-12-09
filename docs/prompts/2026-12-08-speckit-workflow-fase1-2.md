# Prompts: Spec Kit-workflow for fase 1 og fase 2

- **Dato:** 2026-12-08
- **Værktøj:** Claude Code med Spec Kit (`/speckit-*`-skills i `.claude/skills/`)
- **Formål:** At køre hele workflowet igennem for fase 1 (frokostbetaling) og fase 2 (takeaway)
  ud fra constitution versionsforslag 2.0.0.

## Sådan bruger du filen

1. **Start på en ny branch.** Workflowet overskriver de nuværende `spec.md`, `plan.md` og
   `tasks.md` (fase 1) og `spec2.md`, `plan2.md` og `tasks2.md` (fase 2).
2. **Kør prompterne i rækkefølge.** Kopiér én kodeblok ad gangen ind i Claude Code.
   - Gennemgå resultatet, før du går videre.
   - Svar på AI'ens spørgsmål, når den stiller dem.
3. **Udskift alle `@<...>`-pladsholdere** med stien til jeres egne kildefiler. Det gælder
   interviewnoter, BPMN, gap-analyse, kassedata og `Prisoversigt.xlsx`. Filerne ligger ikke i
   repoet. I Claude Code vedhæfter `@sti/til/fil` filen.
4. **Udfyld "Resultat" og "Egne ændringer"** nederst efter hvert trin (constitution princip 12).

Den anbefalede rækkefølge er:

| Trin | Fase 1 | Fase 2 |
|---|---|---|
| 1 | specify | |
| 2 | clarify | |
| 3 | plan | |
| 4 | tasks | |
| 5 | analyze | |
| 6 | | specify |
| 7 | | clarify |
| 8 | | plan |
| 9 | | tasks |
| 10 | | analyze |
| 11 | implement | |
| 12 | | implement |

Fase 2 genbruger profil, gæstetype og betaling fra fase 1. Derfor skal plan og tasks for fase 1
ligge klar, før fase 2 specificeres.

---

## Fase 1: Frokostbetaling

### 1.1 Specify

```text
/speckit-specify Fase 1 – Frokostbetaling med digital betalingsbekræftelse.

Skriv spec'en ud fra constitution versionsforslag 2.0.0 (.specify/memory/constitution.md) og gem den som .specify/memory/spec.md. Brug disse kilder:
- Interviewnoter med Martine og Katrine, HUB1, 26/11-2026: @<sti/til/interviewnoter>
- BPMN as-is "Betaling i kantinen": @<sti/til/bpmn-asis-betaling>
- Gap-analyse G1–G6: @<sti/til/gap-analyse>
- Kassedata sep–okt 2026: @<sti/til/kassedata>
- Prisoversigt.xlsx: @<sti/til/Prisoversigt.xlsx>

Featuren:
- Gæsten opretter en profil, logger ind og vælger en standard-HUB (HUB1, HUB2 eller HUB3). HUB1 har salgsstederne Kantinen, Kayīs og Madboderne. HUB2 og HUB3 har hver én kantine.
- Gæsten betaler for én frokost ad gangen med kort, Apple Pay eller MobilePay via Nets testmiljø. Der er ingen saldo og ingen wallet.
- Backenden verificerer betalingen hos Nets, før appen viser frokosten som betalt (C2).
  - En afvist, afventende eller annulleret betaling må aldrig vise en bekræftelse.
  - Gentagne eller samtidige bekræftelser giver præcis én gemt betalingsbekræftelse.
- Efter betalingen viser appen en interaktiv, digital betalingsskærm med dato og salgssted (C3).
  - Skærmens visuelle udtryk skifter fra dag til dag.
  - Gæsten viser skærmen ved buffeten.
  - Der er ingen scanning og intet godkendelsestrin for kokkene.
- Prisen beregnes altid på serveren ud fra den bekræftede gæstetype (C5, C7).
  - En ny gæst er ekstern.
  - Gæsten får først den interne pris, når gæstetypen er bekræftet via en verificeret mailadresse fra en lejer eller af admin.
  - Pris og gæstetype kan aldrig sendes fra klienten.
- Rollerne er Gæst, Personale og Admin. Admin vedligeholder kun stamdata og bekræfter gæstetyper. Appen har ingen rapporter.
- Hver betaling registreres med HUB, salgssted, gæstetype, betalingsmetode, beløb, tidspunkt (UTC), Kilde (App/Historisk import) og Testbetaling (Ja/Nej).
- Historiske kassedata for september og oktober 2026 importeres fra kassesystemets eksportfiler. De blandes aldrig med appdata.
- Data kan trækkes ud til Tableau, som kun har læseadgang. Dashboardet har de fire visninger a–d fra princip 6.

Krav til spec'en:
- Hver user story og hvert funktionelt krav har en kildehenvisning: PF, INT, BPMN, GAP G1–G6, KD eller C1–C12 (princip 1). En funktion uden kilde tages ikke med.
- Tal fra interviewet står som Madkastellets estimater (C5).
- Angiv det højeste antal trin fra åbning af appen til betalingsbekræftelsen (C4).
- Medtag kravet om p95 under 2 sekunder ved mindst det dobbelte af ca. 11 transaktioner pr. minut kl. 11.30–11.44 (C4).
- Lav et afsnit om, hvad fase 1 løser, og hvad den ikke løser. Fase 1 indfører fx ikke en fast kontrol ved buffeten.
- Uden for omfanget er QR-scanning, registrering af udlevering, takeaway (fase 2), mødeforplejning og lokalebooking (fase 3) og live-integration med kassesystemet.
- Medtag edge cases:
  - gentagne bekræftelser fra Nets
  - Nets eller databasen svarer ikke
  - skærmbilleder af betalingsskærmen
  - betalt frokost, der ikke hentes
  - skiftet til vintertid den 25. oktober 2026
  - gæst uden smartphone
  - prisændring midt i frokosten
- Brug højst 3 [NEEDS CLARIFICATION]-markører. Brug ellers rimelige antagelser, og skriv dem i et afsnit med antagelser.
- Skriv på dansk. Navne i kode, API og database er på engelsk.
```

### 1.2 Clarify

```text
/speckit-clarify Gennemgå .specify/memory/spec.md for fase 1 op mod constitution 2.0.0. Fokusér på:
- gæstetype og verificering af lejer-mail
- hvor længe en betalingsskærm gælder
- hvad "dagens visuelle udtryk" konkret er
- betalingsmetoder i Nets testmiljø
- importformatet for de historiske kassedata

Stil højst 5 spørgsmål, og giv et anbefalet svar til hvert.
```

### 1.3 Plan

```text
/speckit-plan Lav planen for fase 1 ud fra .specify/memory/spec.md og gem den som .specify/memory/plan.md.

Brug de teknologiske rammer fra constitution:
- Frontend: React Native med Expo, med webversionen som PWA i Docker
- Backend: Node.js med Express og et REST API med OpenAPI og Swagger UI
- Database: PostgreSQL med versionerede migrationer
- Betaling: Nets testmiljø bag et adapter-interface
- Tests: Insomnia og k6 som container
- Drift: Docker Compose
- Rapportering: Tableau

Planen SKAL indeholde:
- Constitution Check for alle 12 principper. Begrund hver BØR-afvigelse.
- Moduler med klare grænser: brugere, HUB'er og salgssteder, produkter og priser, betalinger og dataimport.
- Adapter-interfaces for betalingsgatewayen og kassesystemet. Vis, hvordan fase 2 og fase 3 kan tilføjes uden at ændre kernen.
- Datamodel i 3NF med primærnøgler, foreign keys, separate tabeller for HUB og salgssted og beløb som heltal i øre. Gem den i .specify/data-model-fase1.md.
- OpenAPI-kontrakt i .specify/memory/contracts/openapi-core.yaml med ensartet fejlformat, 401/403 og idempotent betalingsbekræftelse.
- En oversigt for kort, Apple Pay og MobilePay over, hvad der testes i Nets testmiljø, hvad der simuleres, og hvad der er udskudt (C7).
- Teststrategi, der dækker alle punkter i princip 11, plus hvordan k6-belastningstesten måler p95.
- Timeouts mod Nets og databasen, logning uden secrets og healthchecks.
- Opstart med docker compose up --build, seed-data og .env.example.
- Hvordan Tableau får læseadgang (CSV-eksport eller et view, der kun kan læses fra).
- Research i .specify/research-fase1.md og quickstart i .specify/quickstart.md.
```

### 1.4 Tasks

```text
/speckit-tasks Lav tasks for fase 1 ud fra plan.md, spec.md, data-model-fase1.md og openapi-core.yaml, og gem dem som .specify/memory/tasks.md.
- Organisér dem efter user story, så MVP'en (betaling og betalingsskærm) kan bygges og testes først.
- Hver task har en fil-sti, og tasks, der kan køre parallelt, er markeret [P].
- Medtag tasks for alle automatiske tests i princip 11, k6-testen, migrationer og seed-data.
- Medtag også tasks for Docker Compose med healthchecks, README (opstart, iPhone-demo, import og demoforløb) og opdatering af promptloggen.
```

### 1.5 Analyze

```text
/speckit-analyze Kør en konsistensanalyse af spec.md, plan.md og tasks.md for fase 1 op mod constitution 2.0.0.
- Fremhæv krav uden tasks, tasks uden krav og brud på SKAL-regler.
- Fremhæv også modstrid mellem spec, plan og OpenAPI-kontrakten.
- Foreslå konkrete rettelser, men ret ikke noget, før jeg har godkendt det.
```

---

## Fase 2: Takeaway

### 2.1 Specify

```text
/speckit-specify Fase 2 – Takeaway med forudbetaling og afhentningstidspunkt.

Skriv spec'en ud fra constitution versionsforslag 2.0.0 og fase 1's spec (.specify/memory/spec.md), og gem den som .specify/memory/spec2.md. Brug disse kilder:
- Interviewnoter 26/11-2026: @<sti/til/interviewnoter>. Om takeaway: den er svær at snyde med, fordi den er forudbetalt. Værdien ligger i bestilling og planlægning og ikke i betalingskontrol.
- Kassedata sep–okt 2026 med takeaway-arkene i HUB2 Kantinen-filerne: @<sti/til/kassedata>
- Prisoversigt.xlsx: @<sti/til/Prisoversigt.xlsx>
- Gap-analyse (G4 og G6): @<sti/til/gap-analyse>

Featuren:
- Gæsten bestiller en eller flere takeaway-retter, vælger afhentnings-HUB, -dag og -tidspunkt og betaler med kort, Apple Pay eller MobilePay.
  - Gæsten bruger samme profil og samme betaling via Nets som i fase 1 (C8).
  - Der er ingen saldo og ingen egen betalingsløsning.
- Når betalingen er verificeret hos Nets, viser appen en ordrebekræftelse med ordrenummer, retter, afhentningssted og -tidspunkt.
- Kun betalte bestillinger sendes til køkkenet (C2). Én betaling giver højst én takeaway-bestilling, også ved gentagne eller samtidige bekræftelser.
- Personale ser en oversigt over betalte bestillinger pr. HUB og afhentningstidspunkt og kan opdatere deres status, fx klar eller udleveret.
- Prisen beregnes på serveren (C5 og C7).
- Bestillinger registreres med HUB, salgssted, gæstetype, betalingsmetode, beløb, tidspunkt (UTC), Kilde og Testbetaling (C5).

Krav til spec'en:
- Hver user story og hvert krav har en kildehenvisning: PF, INT, KD-TA (takeaway i kassedata), KD-PRIS, GAP G4/G6, AFG, 001 (fase 1-spec) eller C1–C12.
- Lav en faktaboks med takeaway-tallene fra kassedataene: produkter, antal, omsætning og antal bestillinger pr. måned. Notér, at alt takeaway i dag bogføres i HUB2 Kantinen.
- Angiv det højeste antal trin fra åbning af appen til en bekræftet takeaway-bestilling (C4).
- Medtag edge cases:
  - bestilling efter fristen
  - et udsolgt eller deaktiveret produkt
  - et afhentningstidspunkt, der er passeret
  - gentagne bekræftelser
  - Nets svarer ikke
  - en bestilling, der ikke bliver hentet
  - skiftet til vintertid
- Uden for omfanget er refusion og annullering efter betaling (medmindre kilderne kræver det), mødeforplejning og lokalebooking (fase 3) og live-integration med kassesystemet.
- Brug højst 3 [NEEDS CLARIFICATION]-markører, fx til afhentningsintervaller, bestillingsfrist og intern takeaway-pris. Skriv øvrige antagelser i et afsnit med antagelser.
- Skriv på dansk. Navne i kode, API og database er på engelsk.
```

### 2.2 Clarify

```text
/speckit-clarify Gennemgå .specify/memory/spec2.md for fase 2. Fokusér på:
- afhentningsintervaller og bestillingsfrist
- hvor mange dage frem der kan bestilles
- om interne gæster har en anden takeaway-pris
- hvilket salgssted i HUB1 der udleverer takeaway
- hvilke statusser køkkenet kan sætte

Stil højst 5 spørgsmål, og giv et anbefalet svar til hvert.
```

### 2.3 Plan

```text
/speckit-plan Lav planen for fase 2 ud fra .specify/memory/spec2.md og gem den som .specify/memory/plan2.md.
- Byg videre på plan.md og datamodellen fra fase 1. Takeaway er et nyt modul, der genbruger profil, gæstetype, priser og betalingsmodulet uden at ændre kernen (C8).
- Planen SKAL indeholde:
  - Constitution Check for alle 12 principper
  - datamodellen for takeaway i .specify/data-model.md
  - OpenAPI-kontrakten i .specify/memory/contracts/openapi-takeaway.yaml
  - hvordan betaling og oprettelse af bestillingen sker i én databasetransaktion (C9)
  - idempotens ved gentagne bekræftelser
  - endpoints og rolle-tjek for Personales oversigt
  - teststrategi for princip 11
  - research i .specify/research.md og quickstart i .specify/quickstart2.md
```

### 2.4 Tasks

```text
/speckit-tasks Lav tasks for fase 2 ud fra plan2.md, spec2.md, data-model.md og openapi-takeaway.yaml, og gem dem som .specify/memory/tasks2.md.
- Organisér dem efter user story med fil-stier og [P]-markering.
- Marker tydeligt, hvilke tasks der afhænger af tasks i fase 1.
- Medtag tests for betalte og ubetalte bestillinger, idempotens, 401/403 og Personales oversigt.
```

### 2.5 Analyze

```text
/speckit-analyze Kør en konsistensanalyse af spec2.md, plan2.md og tasks2.md op mod constitution 2.0.0 og op mod fase 1.
- Tjek især, at takeaway bruger samme betaling som frokost, at ingen ubetalt bestilling kan nå køkkenet, og at OpenAPI-kontrakterne ikke modsiger hinanden.
- Foreslå rettelser, men ret ikke noget, før jeg har godkendt det.
```

---

## Implementering

Kør implementeringen fase for fase. Gennemgå og commit efter hver user story.

```text
/speckit-implement Implementér fase 1 ud fra .specify/memory/tasks.md.
- Start med setup og fundament, derefter MVP'en (betaling og betalingsskærm).
- Stop efter hver user story, så jeg kan gennemgå og teste, før du fortsætter.
- Marker færdige tasks med [X] i tasks.md.
- Opdater spec, plan og tasks, hvis noget ændres undervejs (C12).
```

```text
/speckit-implement Implementér fase 2 ud fra .specify/memory/tasks2.md oven på den færdige fase 1.
- Stop efter hver user story, så jeg kan gennemgå og teste.
- Marker færdige tasks med [X], og hold spec2, plan2 og tasks2 opdateret (C12).
```

---

## Resultat

- _(udfyldes efter hvert trin: hvilke filer der blev lavet, og hvilke spørgsmål AI'en stillede)_
- **1.1 Specify (2026-12-08):** `.specify/memory/spec.md` er skrevet forfra med 5 user stories,
  FR-001–FR-034 med kildehenvisninger, 11 succeskriterier, 14 edge cases og et afsnit om, hvad
  fase 1 løser og ikke løser. Derudover er `.specify/memory/checklists/requirements.md` og
  `.specify/feature.json` lavet. AI'en brugte ingen [NEEDS CLARIFICATION]-markører og stillede
  ingen spørgsmål. Kildefilerne var ikke vedhæftet (pladsholderne var ikke udskiftet), så tal og
  citater er overtaget fra den tidligere spec og constitution.
- **1.2 Clarify (2026-12-09):** AI'en stillede 5 spørgsmål med et anbefalet svar til hvert og
  skrev svarene ind i `.specify/memory/spec.md` under Clarifications, Session 2026-12-09:
  1. **Lejer-mail:** En særskilt arbejdsmail verificeres med et link, der kun virker én gang og
     udløber efter 24 timer. En arbejdsmail kan kun være verificeret på én konto ad gangen. Et
     lejerdomæne bekræfter den interne gæstetype automatisk (ny FR-005a).
  2. **Hvor længe betalingsskærmen gælder:** til og med kl. 23.59.59 dansk tid på betalingsdagen
     (FR-021).
  3. **Dagens visuelle udtryk:** en farve fra en palet på 7 og et symbol fra et sæt på 12. Serveren
     vælger dem ud fra den danske dato og en hemmelig nøgle. To dage i træk har aldrig samme
     kombination (FR-019, SC-006).
  4. **Betalingsmetoder:** Kort testes i Nets testmiljø. MobilePay testes i Nets testmiljø, hvis
     der findes et testflow, og simuleres ellers. Apple Pay simuleres altid. Gæsten udfylder
     betalingsoplysningerne, før betalingen godkendes (FR-009, FR-015, FR-017 og ny FR-017a).
  5. **Importformat:** CSV (UTF-8, semikolon, decimalkomma) med én række pr. transaktionslinje.
     Kun frokostlinjer importeres. Salgssted, transaktions-ID og linjenummer bruges som nøgle mod
     dubletter (ny FR-031a).

  Gruppen valgte AI'ens anbefalede svar på alle 5 spørgsmål og ændrede selv svaret på spørgsmål 4
  (se "Egne ændringer"). Checklisten (`checklists/requirements.md`) er stadig opfyldt med 25 af 25
  punkter. Åbne punkter:
  - FR-015 skal nu også tillade simulerede betalinger. Det skal begrundes i planens Constitution
    Check op mod C7.
  - CSV-formatet skal tjekkes mod kassesystemets rigtige eksportfiler.
  - `plan.md`, `tasks.md`, datamodellen og OpenAPI-kontrakten skal laves igen med de nye FR-numre.
- **1.3 Plan (2026-12-09):** `plan.md`, `research-fase1.md` (R1–R14),
  `data-model-fase1.md`, `contracts/openapi-core.yaml` (32 stier, 39 operationer) og
  `quickstart.md` er skrevet forfra ud fra spec'en fra 2026-12-09. AI'en stillede ét spørgsmål:
  importformatet fra clarify (CSV pr. transaktionslinje) passede ikke med researchen fra 7/12, som
  viser summerede Excel-filer. Gruppen valgte Excel-filerne, og FR-031a blev rettet. Planens
  Constitution Check har to noter (C2 og C7): simulerede betalinger bryder ordlyden "Alle
  betalinger SKAL gennemføres i Nets testmiljø". Planen foreslår en præcisering af C7 i
  versionsforslag 2.0.0. En websøgning viste, at Nexi Checkouts testmiljø kun dokumenterer kort og
  faktura, så MobilePay simuleres som standard.
- **1.5 Analyze (2026-12-09, før 1.4):** Trin 1.4 Tasks blev sprunget over, så analysen kørte mod
  `tasks.md` fra 7/12. AI'en ændrede ingen filer og fandt 18 problemer:
  - **2 CRITICAL:**
    - `tasks.md` var forældet: gamle FR-numre og navnene `outlets`, `lessees` og `failed`.
    - FR-017a (testkort, swipe og Face ID) havde ingen tasks.
  - **4 HIGH:**
    - FR-005a (arbejdsmail) havde ingen tasks.
    - Tasks byggede et andet design end planen (genbrug af en afventende betaling, 12 paletter og
      24 symboler, `POST` i stedet for `PUT`).
    - Flere dele af planen havde ingen tasks, fx `payment_confirmations`, `cancel` og `channel`.
    - FR-011 sagde "hos Nets", selvom simulerede betalinger verificeres hos den simulerede
      gateway.
  - **K1:** Constitution 2.0.0 er ikke vedtaget.
  - **Resten:** mindre punkter om C9-testen for rollback, HUB-referencen, kilder til FR-017a,
    "ét tryk" i trin 1, sider uden login-krav, endpoints uden FR og sporbarhedstabellen.

  Dækningen var 95 % pr. FR, men kun 57 % af FR'erne havde tasks, der passede til det nuværende
  design.
- **Rettelser efter analysen (2026-12-09):** Gruppen godkendte 12 rettelser, som AI'en lavede:
  - **spec.md:**
    - FR-011, US1 scenarie 1 og `PaymentConfirmation` nævner nu den simulerede gateway.
    - `Payment` har ikke længere `unknown` og `historical_import`.
    - FR-010 definerer et trin som én skærm, og trin 1 er ét tryk på et kort pr. salgssted.
    - FR-017a har fået kilder.
    - Antagelserne har tidsgrænserne fra planen.
    - Sporbarhedstabellen har FR-005a, FR-017a og FR-031a.
  - **plan.md:**
    - Constitution Check, princip 9, forklarer, at HUB følger af salgsstedet.
    - Teststrategien har en ny række: "Fejl under bekræftelsen ruller alt tilbage".
    - `pay/` og `simulated/` ligger under `(guest)/`.
  - **openapi-core.yaml:**
    - `/lunch/menu` giver alle salgssteder i HUB'en.
    - `GET /payments/mine` er nyt.
    - Alle summaries nævner et FR (34 stier, 41 operationer).
  - **quickstart.md:** Demotrin 1–2 er rettet.
- **1.4 Tasks (2026-12-09, efter rettelserne):** `tasks.md` er lavet igen med 103 tasks i 8
  faser:
  - Setup 10, Foundational 26, US1 23, US2 9, US3 8, US4 6, US5 10 og Polish 11.
  - 58 tasks er markeret [P].
  - Alle FR'er (inkl. FR-005a, FR-017a og FR-031a) og SC-001–SC-011 har mindst én task, og hver
    række i planens teststrategi har en test-task.
  - MVP'en er Setup, Foundational, US1 og US2 (T001–T068).
  - Simuleringen (T044, T052 og T056) må først merges, når constitution 2.0.0 er vedtaget.

  Åbne punkter:
  - `pos_name` for HUB2 og HUB3 skal tjekkes mod kassefilernes navne (T023).
  - Lejernavnene i seed ("Nordlys A/S" og "Havblik ApS") er testdata, som AI'en har fundet på.
- **Fase 1 på Git (2026-12-09):** Arbejdet er committet i to commits på `Kena` og pushet: én for
  præciseringen af constitution og én for spec, plan og tasks. Gruppen besluttede, at `Kena` er
  feature-branch for fase 1. Der er ikke oprettet en PR endnu, fordi målbranchen ikke er
  besluttet. En merge til `DeveloperBranch` giver konflikter i `plan.md`, `tasks.md`,
  `openapi-core.yaml` og `quickstart.md`.
- **2.1 Specify (2026-12-09):** `.specify/memory/spec2.md` er skrevet forfra ud fra constitution
  2.0.0 og fase 1's spec fra 9/12, og `.specify/memory/checklists/requirements-fase2.md` er lavet.
  - Kildefilerne var ikke vedhæftet (stierne i prompten var pladsholdere). Faktaboksens tal er
    overtaget fra spec og research fra 7/12:
    - September: 1.128 stk., 45.100 kr. og 514 bestillinger.
    - Oktober: 1.000 stk., 40.000 kr. og 454 bestillinger.
    - 10 varer. Alt bogføres i HUB2 Kantinen.
  - Indhold:
    - 5 user stories, FR-001–FR-035, SC-001–SC-010 og 15 edge cases.
    - Højst 4 trin. Betalingen er den samme som i fase 1, inkl. simuleret MobilePay og Apple Pay.
  - AI'en tilføjede selv:
    - "Udsolgt" for personalet (FR-024), så edge casen om en udsolgt ret kan opstå.
    - Et krav om, at takeaway ikke tælles to gange i importen (FR-031).
  - AI'en brugte 3 [NEEDS CLARIFICATION]-markører med et anbefalet svar til hver. Gruppen valgte
    A på alle tre (spec2.md, Clarifications, Session 2026-12-09):
    1. **Afhentningstider:** intervaller på 15 minutter i et tidsrum, som admin sætter (testdata
       kl. 15.00–17.00).
    2. **Bestillingsfrist:** kl. 14.00 samme dag og 5 åbningsdage frem.
    3. **Intern pris:** samme pris for alle (40 kr.), gemt pr. gæstetype.

  Checklisten er opfyldt med 16 af 16 punkter. Åbent punkt: Faktaboksen skal tjekkes mod
  kassedataene, også fordelingen pr. vare. `plan2.md`, `tasks2.md`, `research.md`,
  `data-model.md`, `quickstart2.md` og `openapi-takeaway.yaml` er stadig fra 7/12 og skal laves
  igen.
- **2.2 Clarify (2026-12-09):** Tre af de fem fokuspunkter var allerede afklaret under specify
  (intervaller og frist, dage frem og intern pris), så AI'en stillede kun 3 spørgsmål. Svarene
  står i `spec2.md` under Clarifications, Session 2026-12-09:
  1. **Salgssted i HUB1:** AI'en anbefalede kun Kantinen. Gruppen svarede selv, at det skal kunne
     ændres på administrationssiden, fordi gruppen ikke ved, om takeaway kun udleveres i én HUB
     eller fra en kantine i hver HUB. Admin slår takeaway til og fra pr. salgssted, og testdata
     bruger kantinen i hver HUB (FR-005, FR-025, ny edge case).
  2. **Køkkenets statusser:** "Klar til afhentning" (valgfri) og "Udleveret". Den seneste
     markering kan fortrydes samme dag, og "Ikke afhentet" sætter systemet selv (FR-022, nyt US3
     scenarie 4, SC-010).
  3. **"Ikke afhentet":** sættes ved midnat dansk tid. Indtil da kan personalet udlevere, også
     efter afhentningstidsrummet (FR-023, US3 scenarie 5, Edge Cases).

  Checklisten (`requirements-fase2.md`) er stadig opfyldt med 16 af 16 punkter.
- **2.3 Plan (2026-12-09):** `plan2.md`, `research.md` (R1–R14), `data-model.md`,
  `openapi-takeaway.yaml` og `quickstart2.md` er skrevet forfra og bruger fase 1's navne
  (`sales_points`, `tenants`) og spec2's FR-numre. Constitution Check giver alle 12 principper ✅,
  men princip 6 og 8 forudsatte tre rettelser i fase 1's kerne (K1–K3). Gruppen godkendte dem
  samme dag, og de er rettet i `plan.md`, `tasks.md` (T029, T030, T044, T045, T085, T089),
  `research-fase1.md`, `data-model-fase1.md` og `openapi-core.yaml`. Frokostens adfærd er
  uændret, og `openapi-core.yaml` er stadig gyldig (34 paths, 41 operationer). Samtidig er
  noterne om, at fase 2's filer "skal laves igen", fjernet:
  - **K1**: `PaymentService.start()` mangler retur-adresse og tekst pr. formål.
  - **K2**: `purchaseId` i `Checkout` og `SimulatedCheckout` er et frokost-navn.
  - **K3**: `reporting.v_sales` tæller takeaway-betalinger som frokost uden et filter på `purpose`.

  Kontrakten er valideret med et script: 18 paths, 19 operationer, 26 skemaer, ingen manglende
  referencer, ingen overlap med `openapi-core.yaml`, og alle operationer nævner et FR. Planen
  samler afhentningen og menuen på én skærm, så takeaway holder sig inden for 4 trin, også når
  forsiden tælles (research R13). FR-008 bør justeres ved `/speckit-analyze`.
- **2.4 Tasks (2026-12-09):** `tasks2.md` er skrevet forfra med 76 tasks: Setup T001–T004,
  Foundational T005–T013, US1 T014–T034, US2 T035–T042, US3 T043–T051, US4 T052–T057, US5
  T058–T066 og Polish T067–T076. 42 tasks er markeret [P]. Fase 2 bygger ikke kernen igen, men
  kræver fase 1's kerne-tasks inkl. K1–K3. MVP'en er US1 + US2. Tabellerne "Dækning af princip
  11" og "Dækning af krav" viser, at hvert FR og SC har mindst én task.
- **2.5 Analyze (2026-12-09):** 16 fund (2 HIGH, 6 MEDIUM, 8 LOW), ingen kritiske og ingen brud på
  constitution. Takeaway bruger samme betaling som frokost, og kun bekræftelsens handler kan gøre en
  bestilling synlig for køkkenet. Kontrakterne modsiger ikke hinanden i indhold. Gruppen
  godkendte rettelser af de 8 HIGH- og MEDIUM-fund:
  - F2: FR-008 tæller nu forsiden med og har afhentningen på menuskærmen (som R13).
  - D1: Constitution Check, række 7, begrunder personalets markering af udsolgt.
  - C1: En udskudt trigger kræver en bekræftet betaling, før en bestilling får status.
  - E1: Backendens validering af produkttypen accepterer `takeaway`.
  - Fase 1-rettelserne K4–K7: 409 `PAYMENT_PENDING` pr. formål (F1), `start(tx, …)` og
    `openCheckout()` (F3), kontrolscriptet tillader udvidelser (F4) og YAML-fejlen i
    `Error.message` (F5).

  De 8 LOW-fund er ikke rettet. Task-numrene T001–T076 er uændrede.

## Egne ændringer

- _(udfyldes af gruppen)_
- **2.5 Analyze (2026-12-09):** Gruppen valgte at rette de 8 HIGH- og MEDIUM-fund, før fase 2
  blev committet, og at tagge versionerne som `fase1-v1` og `fase2-v2`, fordi tags med navnene V1–V3
  allerede findes i repoet.
- **1.2 Clarify, spørgsmål 4 (2026-12-09):** AI'en anbefalede, at Apple Pay blev udskudt.
  Gruppen besluttede i stedet, at Apple Pay simuleres, så det kan vises i demoen. Gruppen tilføjede
  også, at gæsten skal udfylde betalingsoplysninger, før testmiljøet godkender betalingen: en
  kortformular for kort, et mobilnummer for MobilePay og to tryk på en simuleret Apple Pay-knap
  for Apple Pay (FR-017a).
- **1.3 Plan, importformat (2026-12-09):** Gruppen rettede svaret på clarify-spørgsmål 5 fra "CSV
  med én række pr. transaktionslinje" til kassesystemets summerede Excel-filer (tre ark pr. fil;
  PLU 378/381), fordi researchen fra 7/12 viste, at det er de rigtige filer (FR-031a).
- **1.3 Plan, constitution og testoplevelse (2026-12-09):**
  - Gruppen tilføjede præciseringen til princip 7 i constitution-forslaget 2.0.0, med en
    henvisning i princip 2: metoder, som Nets' testmiljø ikke understøtter, må simuleres, når de
    vises og registreres som "Simuleret".
  - Gruppen bad om, at testmiljøet skal kunne ses i demoen:
    - "TESTMILJØ – ingen rigtige penge" på alle betalingsskærme.
    - Kort: eksempelkort under kortformularen. AI'en forklarede, at Nets' felter ikke kan udfyldes
      automatisk. Gruppen valgte Nets' indlejrede formular med "Kopiér"-knapper frem for en egen,
      simuleret kortformular.
    - Simuleret MobilePay: mobilnummer, "Send" og "Swipe for at betale".
    - Simuleret Apple Pay: to tryk eller Face ID/Touch ID via WebAuthn.

  Spec (FR-017a, US1 scenarie 8–11), research (R1, R2, ny R15), plan, kontrakt (nyt
  `Checkout`-skema og `GET /lunch/purchases/{id}/checkout`) og quickstart er opdateret.
- **1.5 Analyze og 1.4 Tasks (2026-12-09):** Gruppen kørte analysen, før tasks var lavet igen.
  Derfor var de to vigtigste fund, at `tasks.md` var forældet. Gruppen godkendte alle AI'ens
  forslag til rettelser og bad om, at `/speckit-tasks` blev kørt bagefter. Rækkefølgen blev
  dermed analyze → rettelser → tasks. Analysen bør køres igen mod den nye `tasks.md`, før
  implementeringen begynder.
- **2.2 Clarify, spørgsmål 1 (2026-12-09):** AI'en anbefalede, at kun Kantinen i HUB1 udleverer
  takeaway. Gruppen besluttede i stedet, at admin skal kunne slå takeaway til og fra pr. salgssted
  på administrationssiden, fordi det er usikkert, om takeaway kun udleveres i én HUB eller fra en
  kantine i alle tre HUB'er. Det skal afklares med Madkastellet.
