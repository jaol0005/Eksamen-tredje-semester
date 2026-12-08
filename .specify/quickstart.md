# Quickstart: Validér fase 1 – Frokostbetaling

**Plan**: [plan.md](./memory/plan.md) | **Kontrakt**: [contracts/openapi-core.yaml](./memory/contracts/openapi-core.yaml)

Denne guide viser, at frokostbetaling, betalingsskærm og datagrundlag virker fra ende til anden.
Den beskriver ikke koden. Fase 2 har sin egen guide i [quickstart2.md](./quickstart2.md).

## Forudsætninger

- Docker og Docker Compose.
- `.env` oprettet ud fra `.env.example`; vælg eksplicit `PAYMENT_GATEWAY=nets_test` eller `fake`.
  Nets credentials og webhook authorisation indsættes kun lokalt fra virksomhedens testkonto og
  må aldrig deles eller committes. Angiv HTTPS `PUBLIC_WEB_URL` og `DAILY_THEME_SECRET`.
- PWA/API kører på samme origin i Compose. Til Nets og fysisk telefon kræves HTTPS med identisk
  registreret return URL; lokalt HTTP er kun til fake/offline demo.
- Web bruger cookie + CSRF; native bruger SecureStore. Native builds og appbutikspublicering er
  ikke en del af eksamensafprøvningen.
- Kassesystemets eksportfiler (ti `HUB* … 2026-09/10 … .xlsx`) lagt i `data/kassedata/`.
- Tableau Desktop til afsnit 6.

## 1. Start løsningen

```bash
docker compose up --build
```

Forventet: `web`, `api`, `db` og `mail` er healthy; Swagger UI på
`http://localhost:3000/api/docs`; Mailpit på `http://localhost:8025`; seed har indlæst HUB1–3, de
fem salgssteder, Frokost med priser (intern 30,95 kr., ekstern 61,90 kr.), to lejere og
testbrugere for hver rolle og gæstetype.

## 2. Automatiske tests

```bash
docker compose run --rm api npm test
```

Forventet: alle tests består, herunder `payments-verify`, `lunch-*`, `users-guest-type`,
`admin-masterdata`, `import` og `reporting-view`.

## 3. Demoforløb på iPhone (US1, US2, SC-001, SC-004, SC-005)

| # | Handling | Forventet |
|---|---|---|
| 1 | Log ind som ekstern testgæst i Safari på iPhone | Forsiden viser "Køb frokost" med standard-HUB |
| 2 | Tryk "Køb frokost" og vælg frokost (trin 1) | Salgssted forvalgt; pris 61,90 kr. |
| 3 | Vælg Kort og tryk "Betal" (trin 2) | Nets' testbetalingsside åbner |
| 4 | Betal med Nets' testkort (trin 3) | Først "Betalingen afventer bekræftelse"; efter server-side verificeret charge vises "Betalt" og betalingsskærmen. Højst 3 trin talt |
| 5 | Se på betalingsskærmen og rør ved den | "Testbetaling", dato, HUB og salgssted, dagens farver og symbol, ur med sekunder; ringeffekt ved berøring |
| 6 | Luk appen, åbn den igen, gå til "Mine køb" | Dagens køb har "Vis betalingsskærm" |
| 7 | Gentag 2–4 og annullér på Nets' side | Retur alene ændrer ikke betaling; backend verificerer, hvorefter "Betalingen blev annulleret" vises |
| 8 | Gentag 2–4 med Nets' afviste testkort | Ingen betalingsskærm; `failed/declined` vises som "Betalingen blev afvist" |
| 9 | Vis skærmen for en "kok" uden at de trykker på noget | Intet trin for køkkenet (SC-004) |

**Trintælling (SC-001)**: fra forsiden er der 3 trin –
(1) "Køb frokost" → salgssted og frokost er forvalgt, tryk "Fortsæt til betaling"; (2) Kort er
forvalgt, tryk "Betal"; (3) betal på betalingssiden. Derefter åbner betalingsskærmen automatisk.
I alt 3 tryk i appen plus betalingssiden. Dette planlagte forløb er endnu ikke verificeret mod
virksomhedens Nets-konto.

## Login/session og gatewayadskillelse

- Web: login sætter `__Host-madkastellet_session` med HttpOnly/Secure/SameSite=Lax; JavaScript må
  ikke læse JWT. Hent CSRF-token og afprøv beskyttet mutation og logout/revokering.
- Native (når buildmiljø tillader): bearer-token lagres i SecureStore, slettes ved logout, og
  udløbet token kræver login. Samme backendroller giver 401/403 på alle platforme.
- `PAYMENT_GATEWAY=fake` viser `paymentGateway=fake`; Nets-testkort viser `paymentGateway=nets_test`.
  De to forløb må aldrig blandes. Testkorteksempler står i research-fase1.md; credentials og
  kortdata må ikke indgå i logs eller dokumentation.

## 4. Gæstetype og pris (US3, SC-008)

1. Log ind som "angivet intern, ikke bekræftet" → frokost koster 61,90 kr.
2. Profil → "Jeg arbejder hos en lejer" → mail med lejerdomæne → åbn linket i Mailpit → status
   "Intern bekræftet" → frokost koster 30,95 kr.
3. I Swagger UI: `POST /api/lunch/purchases` med `"price": 1` eller `"guestType": "internal"` → 400.

## 5. Admin og fejlkoder (US4)

- Som admin: ny pris for ekstern frokost → næste køb bruger den; tidligere køb i "Mine køb" har
  det gamle beløb.
- `POST /api/admin/prices` med gæstetoken → 403; uden token → 401.

## 6. Import og Tableau (US5, SC-006, SC-007)

```bash
docker compose exec api npm run import -- /data/kassedata/*.xlsx
```

- Kør kommandoen igen → "Allerede importeret", ingen nye rækker.
- Som `tableau_reader`:
  `SELECT sum(quantity), sum(amount_ore) FROM reporting.v_sales WHERE source = 'Historisk import'
  AND sales_type = 'lunch' AND period_month = '2026-09-01'` → 25458 og 81367550.
- `SELECT count(DISTINCT quarter_start_local) FROM reporting.v_quarter_activity WHERE
  period_month = '2026-09-01' GROUP BY hub` → 12 for hver HUB.
- Testbetalingerne fra afsnit 3 står med `source = 'App'`, `is_test = true`, HUB, salgssted,
  gæstetype og metode.
- `INSERT` som `tableau_reader` → permission denied.
- Åbn `tableau/madkastellet.twb` → visning a–d for HUB1–3 og noten om HUB1's tre salgssteder.

## 7. Belastningstest (SC-002)

```bash
docker compose --profile load run --rm k6 run /scripts/lunch.js
```

Forventet: tærsklen `p(95)<2000` for statusopslag er opfyldt ved 30 køb/min (mod
`FakePaymentGateway`).
