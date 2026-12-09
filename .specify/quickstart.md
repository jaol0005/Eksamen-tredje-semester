# Quickstart: Validér fase 1 – Frokostbetaling

**Date**: 2026-12-09 | **Plan**: [plan.md](./memory/plan.md) |
**Kontrakt**: [contracts/openapi-core.yaml](./memory/contracts/openapi-core.yaml) |
**Datamodel**: [data-model-fase1.md](./data-model-fase1.md)

Guiden viser, at frokostbetaling, betalingsskærm, gæstetype og datagrundlag virker fra ende til
anden. Den beskriver ikke koden. Fase 2 har sin egen guide i [quickstart2.md](./quickstart2.md),
som skal laves igen.

## Forudsætninger

- Docker og Docker Compose.
- `.env` oprettet ud fra `.env.example`. Udfyld mindst:
  - `NETS_SECRET_KEY` og `NETS_CHECKOUT_KEY` (testnøgler fra Nets' portal) og `NETS_WEBHOOK_AUTH`
  - `CARD_CHECKOUT_MODE=embedded` (eller `hosted`, hvis den indlejrede formular ikke virker)
  - `JWT_SECRET`, `DAILY_THEME_SECRET` og `TABLEAU_READER_PASSWORD`
  - `PUBLIC_WEB_URL` (`http://localhost:8080` lokalt; tunnelens HTTPS-adresse til iPhone)
  - `CARD_GATEWAY=nets` (eller `fake` uden internet og testnøgle)
  - `MOBILEPAY_MODE=simulated` (eller `nets`, hvis testaftalen har MobilePay)
- Til iPhone: en HTTPS-tunnel til `web` (research-fase1.md R14). HTTPS kræves også af
  Kopiér-knapperne og Face ID (R15).
- Nets' testkort skrevet ind i `frontend/src/config/test-cards.ts` fra Nets' dokumentation.
- Kassesystemets ti eksportfiler (`HUB… 2026-09-01 - 2026-09-30.xlsx` osv.) i `data/kassedata/`.
- Tableau Desktop (afsnit 6).

## 1. Start løsningen (C10)

```bash
docker compose up --build
```

Forventet:

- `db`, `api`, `web` og `mail` bliver healthy (`docker compose ps`).
- Appen kører på `http://localhost:8080`, Swagger UI på `http://localhost:8080/api/docs` og
  Mailpit på `http://localhost:8025`.
- Seed har indlæst:
  - HUB1 (Kantinen, Kayīs, Madboderne), HUB2 og HUB3
  - Frokost med priserne intern 30,95 kr. og ekstern 61,90 kr.
  - to lejere med `.test`-domæner og PLU 378 og 381
  - testbrugere for hver rolle og gæstetype (se README)

## 2. Automatiske tests (C11)

```bash
docker compose run --rm api npm test
```

Forventet: Alle tests består. Det dækker alle rækker i plan.md, "Teststrategi".

## 3. Demoforløb på iPhone (US1, US2, SC-001, SC-003, SC-005, SC-006)

| # | Handling | Forventet |
|---|---|---|
| 1 | Åbn appen i Safari på iPhone, og log ind som den eksterne testgæst | Forsiden viser ét kort pr. salgssted i standard-HUB'en, fx "Frokost – Kantinen · 61,90 kr." |
| 2 | Tryk på et af kortene (**trin 1**, ét tryk) | Næste skærm viser prisen 61,90 kr. og metoderne Kort, MobilePay (simuleret) og Apple Pay (simuleret) |
| 3 | Vælg Kort, og tryk "Betal" (**trin 2**) | Betalingssiden viser "TESTMILJØ – ingen rigtige penge" og "Nets testmiljø" øverst, Nets' kortformular i midten og panelet "Testkort fra Nets" nederst |
| 4 | Tryk "Kopiér" ved kortnummer, udløbsdato og CVC for det godkendte testkort, indsæt dem i Nets' felter, og godkend (**trin 3**) | "Kopieret" vises ved hvert tryk. "Betalingen afventer bekræftelse", derefter åbner betalingsskærmen af sig selv. Tæl trinene: højst 3 |
| 5 | Se på betalingsskærmen, og rør ved den | "Testbetaling", ugedag og dato, salgssted, dagens farve og symbol, mønster i bevægelse, ur med sekunder og en ringeffekt ved berøring |
| 6 | Luk appen, åbn den igen, og gå til "Mine køb" | Dagens køb har "Vis betalingsskærm" |
| 7 | Køb igen med Kort, og annullér på Nets' side | Ingen betalingsskærm. Dansk besked med næste skridt |
| 8 | Køb igen, og kopiér Nets' afviste testkort fra panelet | Ingen betalingsskærm. "Betalingen blev afvist …" |
| 9 | Køb med MobilePay (simuleret). Tryk "Brug testnummer", "Send", og swipe "Swipe for at betale" | Skærmen viser "TESTMILJØ" og "Simuleret". Før swipet sker der intet. Derefter viser betalingsskærmen "Testbetaling" og "Simuleret" |
| 10 | Køb med Apple Pay (simuleret). Tryk én gang på arket, og tryk derefter "Godkend med Face ID" | Ét tryk godkender ikke. Face ID-prompten vises (første gang oprettes en lokal nøgle), og derefter vises betalingsskærmen med "Simuleret" |
| 10a | Gentag med Apple Pay i en browser på en computer, og tryk to gange på arket | To tryk godkender, fordi Face ID ikke findes |
| 11 | Køb med en simuleret metode, og tryk "Afvis" | Ingen betalingsskærm. Dansk besked |
| 12 | Vis skærmen for en "kok", som ikke trykker på noget | Der er intet trin for køkkenet (SC-005) |

**Trintælling (SC-001)** og **resultat mod Nets' testmiljø** (C11) noteres i testrapporten med
skærmbilleder. Notér også, om MobilePay blev testet hos Nets eller simuleret (FR-017).

## 4. Gæstetype og arbejdsmail (US3, SC-004)

1. Log ind som gæsten, der har angivet intern uden bekræftelse. Frokost koster 61,90 kr.
2. Gå til Profil → "Arbejdsmail", og indtast en mail med et lejerdomæne. Åbn linket i Mailpit.
   Status bliver "Intern (bekræftet via arbejdsmail)", og frokost koster 30,95 kr.
3. Åbn det samme link igen. Svaret er "Linket er udløbet eller brugt".
4. Log ind som en anden gæst, og verificér den samme arbejdsmail. Svaret er "Arbejdsmailen er
   allerede i brug" (409), og gæsten forbliver ekstern.
5. I Swagger UI: `POST /api/lunch/purchases` med `"amountOre": 1` eller `"guestType": "internal"`
   giver 400, og der oprettes ingen betaling.

## 5. Admin og fejlkoder (US4)

- Som admin: opret en ny ekstern pris. Næste køb bruger den, mens tidligere køb i "Mine køb"
  beholder deres beløb.
- Som admin: fjern den interne bekræftelse for en gæst. Gæstens næste køb koster den eksterne
  pris.
- Deaktivér et salgssted. Det vises ikke ved nye køb.
- `POST /api/admin/prices` uden token giver 401, og med gæstetoken giver det 403.

## 6. Import og Tableau (US5, SC-007, SC-008, SC-009, SC-010)

```bash
docker compose exec api npm run import -- /data/kassedata
```

- Forventet: ti linjer med "Importeret". Kør kommandoen igen: ti linjer med "Allerede importeret",
  og ingen nye rækker.
- Forbind med `psql` som `tableau_reader`, og kør:

  ```sql
  SELECT sum(quantity), sum(amount_ore)
  FROM reporting.v_sales
  WHERE source = 'Historisk import' AND sales_type = 'Frokost'
    AND period_month = DATE '2026-09-01';
  ```

  Forventet: `25458` og `81367550`.
- `SELECT hub, count(DISTINCT quarter_start) FROM reporting.v_quarter_activity WHERE period_month
  = DATE '2026-09-01' GROUP BY hub;` giver 12 kvarterer for hver HUB.
- Testbetalingerne fra afsnit 3 står i `reporting.v_app_payments` med Kilde = App,
  Testbetaling = Ja, HUB, salgssted, gæstetype, metode og kanal.
- `INSERT INTO reporting.v_sales …` eller `UPDATE public.payments …` som `tableau_reader` giver
  "permission denied".
- Åbn `tableau/madkastellet.twb`, og opdatér datakilden. Visning a–d vises for HUB1–3 med en
  tekst om HUB1's tre salgssteder.
- Reserve uden direkte forbindelse:
  `docker compose exec api npm run export:tableau` skriver CSV-filer til `./exports/`.

## 7. Belastningstest (SC-002)

```bash
CARD_GATEWAY=fake docker compose up -d --build api
docker compose --profile load run --rm k6
```

Forventet: k6 kører 30 køb pr. minut i 5 minutter, og tærsklen `http_req_duration{name:status}
p(95)<2000` er opfyldt. Resultatet ligger i `load/results/summary.json`. Start `api` igen med
`CARD_GATEWAY=nets` bagefter.
