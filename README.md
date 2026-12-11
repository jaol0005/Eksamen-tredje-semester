# Madkastellet Kantineplatform

Selvstændig implementering fra bunden på `jazmin-implementation`. Fase 1 etablerer den fælles kerne
og frokostbetaling; fase 2 er ikke påbegyndt. Constitution 2.1.0 er lokalt godkendt som
arbejdsgrundlag for denne branch, ikke på vegne af gruppen.

## Start PWA-demonstrationen

Forudsætninger: Docker Desktop med Compose, og Node.js 22.13+ til lokale tests.

```bash
cp .env.example .env
```

Gennemgå `.env`. De indbyggede værdier er kun til lokal udvikling; skift de lokale JWT-, tema-,
database- og demoadgangskoder. Lad `PAYMENT_GATEWAY=fake` være standard til offline demonstration.
Start herefter:

```bash
docker compose up --build -d
docker compose ps
```

- PWA: <http://localhost:8080>
- Swagger UI: <http://localhost:8080/api/docs>
- Mailpit: <http://localhost:8025>
- API health: <http://localhost:8080/api/health>

Med `PAYMENT_GATEWAY=fake` kan du køre et gennemgående lokalt smoke-forløb (opretter og rydder kun sin egen tilfældige testbruger og
betaling i det særskilte fase 1-datavolume):

```bash
docker compose exec -T api node tests/smoke/fake-lunch-flow.mjs
```

Compose bruger sit eget navngivne volumen `madkastellet_jazmin_fase1_postgres_data`. Undlad
`docker compose down -v`; behold volumen, hvis du vil bevare fase 1's lokale data. PostgreSQL og
Mailpit skal være healthy, og API health skal svare `{"status":"ok","db":"ok"}`.

Lokale demobrugere oprettes ved første opstart. Deres fælles adgangskode læses fra `DEMO_PASSWORD`
i `.env`; adresserne står i `backend/seed/index.js`. Seed kører kun i development og må ikke
aktiveres i production.

## Rapportering og Tableau

PostgreSQL-migrationen opretter `reporting.v_sales`, `v_daily_sales`, `v_quarter_activity` og
`v_outlets`. Databaseporten er kun bundet til `127.0.0.1:${DB_PORT}`. Sæt en lokal
`TABLEAU_READER_PASSWORD` i `.env` og genstart API'en for at aktivere Tableau-brugeren. Brug
`localhost`, port `DB_PORT`, database `madkastellet` og skema `reporting` i Tableau Desktop.
Brugeren har kun SELECT på rapporteringsvisningerne; historiske kassedata er endnu ikke importeret.
Den reserverede `data/kassedata/`-mappe indeholder aktuelt ingen eksportfiler.

## Belastningstest

Med `PAYMENT_GATEWAY=fake` og en lokal `DEMO_PASSWORD` kan den fem minutter lange k6-test køres:

```bash
docker compose --profile load run --rm k6
```

Testen opretter en unik midlertidig testbruger og Fake-betalinger; ryd kun den bruger op efter
testen. Brug ikke Nets-miljøet til k6.

### Nets/Nexi testmiljø

Fake er en simuleret betaling uden eksterne nøgler. Nets testmiljø vælges med
`PAYMENT_GATEWAY=nets_test`; indsæt testkontoens Secret Key i `NETS_API_SECRET` og dens offentlige
Checkout Key i `NETS_CHECKOUT_KEY` i `.env`. Sæt `PUBLIC_WEB_URL` og `WEB_ORIGIN` til
`http://localhost:8080`, og genopret API. Den indlejrede Nets-formular bruger kun testkort.
Secret Key forbliver på serveren; Checkout Key bruges af Nets' browserbibliotek. Webhook er
valgfrit på localhost og kan bruges ved senere HTTPS. Produktionsendpoints er blokeret. Faktisk
Nets-testbetaling er endnu ikke verificeret i denne branch. Se `.specify/quickstart.md`.

## Lokale kvalitetskontroller

```bash
cd backend
npm test
npm run lint
cd ../frontend
npm run typecheck
EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1 npm run export:web
```

React Native/Expo deler skærme og klientlogik på web, iOS og Android. Web er PWA og demonstreres
via Docker Compose. Native EAS-profiler, bundle/package identifiers og linking er konfigureret til
senere builds; signing, enhedsafprøvning og appbutikspublicering er ikke gennemført.

## Spec Kit-arbejdsgrundlag

- Constitution: `.specify/memory/constitution.md` (2.1.0).
- Fase 1: `.specify/memory/spec.md`, `plan.md` og `tasks.md`.
- Fase 2: `.specify/memory/spec2.md`, `plan2.md` og `tasks2.md`.
- Vælg fase eksplicit: `bash .specify/scripts/bash/phase-context.sh 1 --json` eller `2 --json`.
- Codex-skills: `.agents/skills/`; `.claude/` er bevaret som reference.

## Bevarede referencer og data

- `data/kassedata/` er reserveret til historiske data. Ignorerede lokale filer håndteres ikke af Git.
- `docs/prompts/` indeholder oprindelig prompthistorik.
- `docs/tableau/` indeholder rapporteringsreferencer.
- Ældre `docs/test/` og Analyze-rapporten er historiske resultater fra gruppens kode, ikke tests af
  denne selvstændige implementering. Nye resultater føres separat i
  `docs/test/independent-implementation-fase1.md`.

Historiske kassedata, oprindelige specs og gruppens referencefiler er bevaret; gruppens tidligere
applikationskode bruges ikke som kilde til den nye implementering. Faktisk produktion, rigtige
betalinger og offentliggørelse i App Store/Google Play er uden for eksamensprojektets scope.
