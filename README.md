# Madkastellet – betalingsplatform for kantinerne

Eksamensprojekt, 3. semester. Gæster betaler frokost på forhånd og viser en betalingsskærm ved
kassen (fase 1) og bestiller takeaway til afhentning (fase 2). Køkkenet ser betalte bestillinger på
en tablet, og administrationen vedligeholder HUB'er, salgssteder, produkter, priser og lejere.
Historiske kassedata og appens salg samles i et read-only skema til Tableau.

| Del | Teknologi |
|---|---|
| Frontend | Expo (React Native Web) som PWA, serveret af nginx |
| Backend | Node 22, Express 5, OpenAPI 3.1 med Swagger UI |
| Database | PostgreSQL 17 (migrationer med node-pg-migrate) |
| Betaling | Nets/Nexi Checkout testmiljø (kort); Apple Pay og MobilePay simuleret med testkort |
| Drift | Docker Compose (db, api, web, mail, k6) |

Spec Kit-filerne ligger i `.specify/` (constitution, spec, plan, tasks og kontrakter), og de
vigtigste prompts ligger i `docs/prompts/`.

## Kom i gang

Kræver kun Docker Desktop (Node skal ikke være installeret).

```bash
cp .env.example .env
```

Ret mindst `JWT_SECRET`, `DAILY_THEME_SECRET` og `TABLEAU_READER_PASSWORD` i `.env` (fx med
`openssl rand -hex 32`). Start derefter:

```bash
docker compose up --build
```

| Adresse | Hvad |
|---|---|
| http://localhost:8080 | Webappen (medarbejder, køkken, administration) |
| http://localhost:8080/api/docs | Swagger UI (API-dokumentation og afprøvning) |
| http://localhost:3000/api/health | Sundhedstjek for API'et |

Ved første opstart køres migrationer, og der oprettes testdata (`SEED_ON_START=true`).

### Testbrugere

Alle har adgangskoden `Madkastellet2026!` (kun testdata – findes i `backend/seed/index.js`).

| Mail | Rolle |
|---|---|
| `mette@klp.test` | Medarbejder hos KLP (HUB1) |
| `ivan@klp.test` | Medarbejder hos KLP (HUB2) |
| `anna@oerestad-raadgivning.test` | Medarbejder hos Ørestad Rådgivning (HUB3) |
| `personale.hub1@madkastellet.test` (også hub2, hub3) | Køkkenpersonale for HUB'ens Kantinen |
| `admin@madkastellet.test` | Administrator |

Lejerdomæner i testdata: `klp.test` og `oerestad-raadgivning.test`. Kun mails på et aktivt lejerdomæne
kan oprette en profil. Eksterne gæster har ikke login: en medarbejder tager dem med som tilkøb, når der
købes frokost (medarbejderpris 30,95 kr., gæstepris 60,95 kr. pr. gæst).

Kører du på en database fra før 11/12, ligger de gamle testbrugere (`gaest.…`) der stadig. Start forfra
med `docker compose down -v && docker compose up --build`, hvis du kun vil have de nye.

### Ugens menu

Menuen hentes fra en menukilde hver søndag for den kommende uge og vises under *Ugens menu* og som
dagens ret ved *Køb frokost*. `MENU_SOURCE=fake` (standard) bruger faste testretter. Med
`MENU_SOURCE=api` og `MENU_API_URL` hentes menuen over HTTP: `GET <MENU_API_URL>?from=ÅÅÅÅ-MM-DD&to=ÅÅÅÅ-MM-DD`
skal svare med JSON, enten en liste eller `{ "days": [...] }` med `{ "date", "title", "description" }`.
Admin kan hente menuen igen under *Administration → Ugens menu*.

## Betaling: testgateway eller Nets

`PAYMENT_GATEWAY=fake` (standard) bruger en lille testside i API'et i stedet for Nets. Den virker
uden internet og bruges til automatiske tests, belastningstest og offline demo. Der er én simuleret
side pr. betalingsmetode, og alle er mærket "Testbetaling":

- **Kort:** en kortformular. Tryk "Udfyld testkort" (4111 1111 1111 1111) og "Betal".
- **MobilePay:** en simuleret telefon med appen. Skriv et telefonnummer (8 cifre), tryk "Fortsæt" og
  "Godkend".
- **Apple Pay:** en simuleret telefon med Apple Pay-arket. Tryk "Betal med sideknappen". Rigtig
  Apple Pay er udskudt, fordi det kræver et offentligt HTTPS-domæne og domæneverificering hos Apple.

Kortnummer og telefonnummer sendes ikke til serveren. Under telefonen ligger testværktøjerne
"Afvis" og "Annullér", så man kan vise en afvist eller annulleret betaling. Testbetalingerne ligger
kun i API'ets hukommelse: genstartes API'et, kan en påbegyndt testbetaling ikke åbnes igen. Vent 15
minutter, eller start forfra med en anden testbruger.

Til demoen mod Nets' testmiljø:

1. Opret en testkonto hos Nets/Nexi (Easy Checkout) og hent **test secret key** og **test
   checkout key** under *Company → Integration*.
2. Sæt i `.env`:
   ```
   PAYMENT_GATEWAY=nets
   NETS_SECRET_KEY=test-secret-key-…
   NETS_CHECKOUT_KEY=test-checkout-key-…
   NETS_WEBHOOK_AUTH=<lang tilfældig værdi>
   ```
3. `docker compose up -d --build api`.
4. Betal med et af Nexis testkort fra tabellen på
   https://developer.nexigroup.com/nexi-checkout/en-EU/docs/test-card-processing/ (fremtidig udløbsdato,
   vilkårlig CVC).

Webhooks sendes kun, når `PUBLIC_WEB_URL` er en HTTPS-adresse. Uden webhooks bekræftes betalingen
alligevel, fordi appen altid spørger Nets (`verify`), når gæsten kommer tilbage, og et job tjekker
afventende betalinger hvert 5. minut.

Nøglerne må aldrig committes – `.env` er i `.gitignore`.

## Demo på iPhone (HTTPS-tunnel)

Nets' retur og "Føj til hjemmeskærm" kræver en offentlig HTTPS-adresse. Med Cloudflare Tunnel:

```bash
docker run --rm --network madkastellet_default cloudflare/cloudflared:latest tunnel --url http://web:80
```

Kopiér adressen (`https://….trycloudflare.com`) til `PUBLIC_WEB_URL` i `.env` og genstart API'et
med `docker compose up -d api`. Åbn adressen i Safari på iPhonen, log ind som gæst, og vælg
*Del → Føj til hjemmeskærm*.

## Demoforløb

1. **Frokost (fase 1):** Log ind som `mette@klp.test` → *Køb frokost* → vælg salgssted → se dagens
   ret → *Tag gæster med* (fx 2) → *Fortsæt til betaling* → *Betal* → godkend → betalingsskærmen
   viser "Testbetaling", dato, ur med sekunder, "1 + 2 gæster", "gælder hele dagen" og dagens mønster.
   Rør skærmen for at se ringen. Billetten kan vises igen hele dagen fra forsiden.
2. **Takeaway (fase 2):** *Takeaway* → vælg retter → vælg tid → *Betal* → godkend →
   bekræftelsen viser T-nummeret og dagens mønster.
3. **Køkken:** Log ind som `personale.hub1@…` på en tablet → bestillingen dukker op inden for
   10 sekunder → *Klar* → *Udleveret*. Gæsten ser status "Klar til afhentning".
4. **Ugens menu:** *Ugens menu* → denne og næste uge, dagens ret er fremhævet.
5. **Administration:** Log ind som `admin@…` → ret medarbejder- eller gæsteprisen, deaktivér et
   salgssted, tilføj et lejerdomæne, hent ugens menu igen, ret takeaway-tider.

De fulde valideringstrin står i `.specify/quickstart.md` (fase 1) og `.specify/quickstart2.md`
(fase 2).

## Tests

```bash
./scripts/backend-dev.sh npx vitest run
```

Kører unit-, integrations- og kontrakttests mod en separat testdatabase (`madkastellet_test`, oprettes
automatisk). Kræver at `db` kører (`docker compose up -d db`). Alternativt, inde i containeren:
`docker compose run --rm api npm test`.

Frontendens logiktests (beløb, tider, kurv, polling):

```bash
./scripts/frontend-dev.sh npx vitest run
```

Lint og typetjek: `./scripts/backend-dev.sh npm run lint` og
`./scripts/frontend-dev.sh sh -c "npx tsc --noEmit && npx eslint ."`.

### Belastningstest (k6)

```bash
docker compose --profile load run --rm k6 run /scripts/lunch.js
```

```bash
docker compose --profile load run --rm k6 run /scripts/takeaway.js
```

Rapporterne skrives til `docs/test/k6-lunch.md` og `docs/test/k6-takeaway.md`. Testene opretter
testgæster og testbetalinger i databasen. Nulstil bagefter med `docker compose down -v` og
`docker compose up -d`, så demo og Tableau ikke viser belastningsdata.

## Import af kassedata

Læg kassesystemets eksportfiler (`HUB1 Kantinen 2026-09-01 - 2026-09-30.xlsx` osv.) i
`data/kassedata/`. Mappen er i `.gitignore` – filerne må ikke ligge i git. Importér:

```bash
docker compose exec api npm run import -- /data/kassedata
```

Samme fil importeres kun én gang (SHA-256). Afstemning: september giver 25.458 frokoster
(81.367.550 øre) og 1.128 takeaway-retter (4.510.000 øre).

## Tableau

Tableau forbinder direkte til PostgreSQL med den read-only bruger `tableau_reader`, som kun kan læse
skemaet `reporting`. Se `docs/tableau/README.md`.

## Fejlfinding

- **API'et starter ikke ("password authentication failed")**: databasen blev oprettet med en anden
  `POSTGRES_PASSWORD`. Kodeordet bruges kun første gang. Nulstil med `docker compose down -v`
  (sletter data) og start igen.
- **Betalingen kommer ikke tilbage til appen på iPhonen**: `PUBLIC_WEB_URL` skal være tunnel-adressen,
  og API'et skal være genstartet efter ændringen.

## Mappestruktur

```
backend/      Express-API: src/modules (users, locations, catalog, payments, lunch, takeaway, import),
              migrations/, seed/, tests/ (unit, integration, contract), openapi.yaml
frontend/     Expo-app: app/ (sider), src/ (API-klient, komponenter, logik), tests/
load/k6/      Belastningstests
docs/         prompts/ (promptlog), test/ (testrapporter), tableau/
.specify/     Spec Kit: constitution, spec, plan, tasks, kontrakter, quickstart
```
