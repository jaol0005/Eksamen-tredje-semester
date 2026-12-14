# Quickstart: Validér fase 2 – Takeaway

**Plan**: [plan2.md](./memory/plan2.md) | **Kontrakt**: [contracts/openapi-takeaway.yaml](./memory/contracts/openapi-takeaway.yaml)

Denne guide viser, at takeaway virker fra ende til anden. Den beskriver ikke koden.

## Forudsætninger

- Docker og Docker Compose.
- `.env` oprettet ud fra `.env.example`; vælg `PAYMENT_GATEWAY=nets_test` eller `fake`. Nets
  testcredentials og webhook authorisation kommer kun fra virksomhedens konto og lagres lokalt.
- HTTPS `PUBLIC_WEB_URL`, registreret return URL og webhook endpoint kræves til faktisk Nets-test.
  Lokalt HTTP kan bruges med FakePaymentGateway. Web bruger cookie + CSRF, native SecureStore
  bearer; begge klienter bruger samme backend.
- Native EAS-build er kun kompatibilitetsforberedelse, ikke påkrævet for PWA-demonstrationen.

## 1. Start løsningen

```bash
docker compose up --build
```

Forventet: `web`, `api` og `db` er healthy; Swagger UI på `http://localhost:3000/api/docs`
viser takeaway-endpoints; seed har indlæst takeaway-retterne, afhentningsopsætning for HUB1–3,
testgæster (intern og ekstern), en personalekonto pr. HUB og en admin.

## 2. Automatiske tests

```bash
docker compose run --rm api npm test
```

Forventet: alle tests består, herunder `tests/integration/takeaway-*.test.js` (betaling,
idempotens, pris, roller, status, import).

## 3. Demoforløb (SC-001, SC-002, US1–US3)

| # | Handling | Forventet |
|---|---|---|
| 1 | Log ind som testgæst på iPhone, vælg Takeaway, læg 2 × *Dagens varme ret* i kurven | Pris pr. ret efter gæstetype |
| 2 | Behold det forvalgte tidspunkt, vælg Kort, tryk "Betal" | Nets' testbetalingsside åbner |
| 3 | Betal med Nets' testkort | Først afventende status; efter backend-verificeret charge ordrestatus `paid`, betalingsstatus `confirmed` og ordrebekræftelse. Højst 4 trin talt |
| 4 | Log ind som personale for samme HUB på en tablet | Bestillingen ses inden for 30 s; produktionslisten viser 2 × *Dagens varme ret* |
| 5 | Gentag 1–3 og annullér på Nets' side | Retur er ikke bevis; efter backendverificering vises annulleret fejl, ingen bekræftelse i køkkenet |
| 6 | Tryk "Klar" og derefter "Udleveret" på den første bestilling | Status skifter hos personale og gæst; et nyt tryk på "Udleveret" giver "Allerede udleveret" |
| 7 | Prøv at vælge et tidspunkt efter fristen | Tidspunktet kan ikke vælges |

**Trintælling (SC-001)**: 3 trin, når den forvalgte tid
passer – (1) retter i kurven; menusiden viser det første ledige afhentningstidspunkt, tryk "Videre
til betaling"; (2) Kort er forvalgt, tryk "Betal"; (3) betal på betalingssiden. Bekræftelsen åbner
automatisk. Vil gæsten have en anden tid, trykker gæsten "Vælg en anden tid", og det giver 4 trin
(T073). Forløbet er planlagt og afventer testkonto-verificering.

## Fælles auth og betaling

- Verificér webcookie/CSRF/logout og rollebeskyttelse efter fase 1's auth-kontrakt.
- Takeaway bruger samme `PaymentService` og gatewayklassifikation som frokost; `paymentStatus` er
  adskilt fra ordrestatus, og `failureReason` er `declined`, `cancelled`, `expired` eller
  `amount_mismatch`.
- PWA i Docker og køkkenoversigt på tablet er eksamensflowet. Native app-links/app-resume afprøves
  kun hvis buildmiljø og verificeret HTTPS-domæne er tilgængelige.

## 4. Kontraktfejl i Swagger UI eller Insomnia

- `POST /api/takeaway/orders` uden token → 401; med personaletoken → 403.
- Samme request med `"price": 1` eller `"guestType": "internal"` → 400.
- `GET /api/staff/takeaway/orders` med gæstetoken → 403.

## 5. Belastningstest (SC-005)

```bash
docker compose --profile load run --rm k6 run /scripts/takeaway.js
```

Forventet: tærsklen `p(95)<2000` er opfyldt ved 30 iterationer/min (mod `FakePaymentGateway`).

## 6. Data til Tableau (SC-006, SC-007)

- Kør importen af kassedata for september 2026 (se README).
- Som `tableau_reader`: `SELECT sum(quantity), sum(amount_ore) FROM reporting.v_sales WHERE
  source='Historisk import' AND sales_type='takeaway' AND ordered_at_local >= '2026-09-01' AND
  ordered_at_local < '2026-10-01'` → 1128 og 4510000.
- Testbestillingerne fra trin 3 står med `source='App'`, `is_test=true`, HUB og gæstetype.
- `INSERT` som `tableau_reader` → permission denied.

## Lokal POC (testdata)

1. Log ind som gæst, åbn **Takeaway**, vælg HUB, antal og en af de viste afhentningstider.
2. Kontrollér den fiktive ret og totalen; betal via konfigureret Fake eller Nets Sandbox. Ordrebekræftelsen vises kun efter serververifikation.
3. Find bestillingen under Profil. Log ind som administrator og åbn køkkenoversigten under Profil; vælg samme HUB og dato, og markér den betalte ordre klar og derefter afhentet.
4. Fiktive retter koster 65 kr./portion. Demotider er hverdage 15–17, 30 minutters slots og 30 minutters frist; de er konfigurerbare i `takeaway_settings` og skal bekræftes med virksomheden. Ingen kortoplysninger anvendes i Fake. Til Nets anvendes kun testkort.

Nets-betaling for takeaway skal verificeres manuelt med Sandbox-konto og testkort; en tidligere succesfuld Nets-frokostbetaling dokumenterer ikke automatisk takeaway-flowet.

Personalerollen skal være knyttet til et salgssted i den pågældende HUB via eksisterende `staff_outlets`; en administrator kan demonstrere alle HUBs. Køkkenoversigten viser ikke afventende eller afviste betalingsforsøg.

### Samlet køb

Åbn Frokost, vælg HUB og salgssted, vælg frokostdatoer og aktivér **Tag aftensmaden med hjem**. Vælg takeaway-portioner, separat afhentningsdato og tidspunkt. Kontrollér totalen og betal én gang. Den samlede bekræftelse linker til takeaway-ordren og Profil med frokostbilletter. Afhentningen er i HUB-kantinen også ved frokost hos Kayīs eller Madboderne.

### Individuel POC
Se projektets README for Docker-opstart, demo-login, lokale URL’er og valg mellem Fake og Nets Sandbox. Afventende betalinger kan genoptages eller afsluttes; ukendt gatewaystatus forbliver afventende.
