# Madkastellet Kantineplatform – Jazmins POC

En individuel mobilvenlig POC til kantinegæster og køkkenpersonale. Fase 1 omfatter registrering, login, arbejdsmailverificering, gæstepriser, frokostkøb til flere personer og datoer samt digitale billetter. Fase 2 omfatter forudbetalt takeaway, kombineret frokost og takeaway, profilens køb og køkkenets ordreoversigt. POC'en er ikke en produktionsløsning.

## Start lokalt

Forudsætninger: Docker Desktop med Compose. Kopiér `.env.example` til `.env`, og erstat pladsholderne for `POSTGRES_PASSWORD`, `JWT_SECRET`, `DAILY_THEME_SECRET` og `DEMO_PASSWORD` med egne stærke lokale værdier. JWT- og temahemmeligheder skal være mindst 32 tegn. Brug en alfanumerisk databaseadgangskode. Behold `PAYMENT_GATEWAY=fake` til demonstration uden personlige betalingsnøgler.

```bash
cp .env.example .env
# Redigér .env lokalt; del eller commit ikke filen.
docker compose up --build -d
docker compose ps
```

- App: http://localhost:8080
- Swagger: http://localhost:8080/api/docs
- Mailpit: http://localhost:8025
- Køkkenoversigt: http://localhost:8080/staff/takeaway

Seed opretter fiktive testkonti ved første opstart. Log ind med `personale@demo.local` eller `admin@demo.local` og den lokale værdi af `DEMO_PASSWORD`; åbn derefter køkkenoversigten. Testgæster er `gaest@demo.local` og `intern@demo.local`. Registrér eventuelt en ny gæst med et af de fiktive domæner nedenfor, og åbn verificeringslinket i Mailpit. Skift ikke databaseadgangskoden i `.env` for en eksisterende database uden samtidig at ændre databasebrugerens adgangskode.

Projektets Compose-volume bevarer data ved genstart. Brug ikke `docker compose down -v`, hvis data skal bevares. Seed er kun beregnet til lokal udvikling.

## Betaling

`PAYMENT_GATEWAY=fake` simulerer betaling uden kortoplysninger og uden Nets-nøgler. Til Nets Sandbox: indsæt egne testnøgler i `.env` som `NETS_API_SECRET` og `NETS_CHECKOUT_KEY`, sæt `PAYMENT_GATEWAY=nets_test`, og brug `PUBLIC_WEB_URL=http://localhost:8080` og `WEB_ORIGIN=http://localhost:8080`. Genopret API-containeren. URL'en til Nets er fast begrænset til `https://test.api.dibspayment.eu`. Indtast kun officielle testkort i Nets' indlejrede formular; brug aldrig rigtige kortoplysninger. Offentlig webhook eller tunnel er ikke nødvendig lokalt. Checkout-nøglen bruges af Nets i browseren; API-hemmeligheden bliver på serveren. Del aldrig `.env` eller dine personlige nøgler.

Gæsten kan genoptage eller afslutte et afventende betalingsforsøg. Hvis Nets ikke kan bekræfte status, forbliver forsøget afventende for at undgå dobbeltbetaling. En afvisning i Nets' formular kan betyde, at checkout stadig er åben, og den skal derfor afsluttes før bestillingen ændres. Brugerens manuelle test af godkendt kombineret Nets-betaling på 160,95 kr. og afvisning i Nets' formular er gennemført; de beviser ikke alle status- og netværksfejl.

## Fiktive data og antagelser

- Nordic Demo: `nordic.example`, HUB1.
- Future Design: `futuredesign.example`, HUB2.
- Urban Solutions: `urbansolutions.example`, HUB3.

Virksomhederne, medarbejdere, takeaway-retter og takeaway-priser er fiktive. Faktiske lejerdata, priser, bestillingsfrister og afhentningstider skal afklares med Madkastellet. Interne priser kræver verificeret arbejdsmail eller administratorgodkendelse. Frokostbilletter bliver aktive på frokostdatoen og udløber ved salgsstedets konfigurerede lukketid. Animation og daglige farver gør statiske screenshots lettere at opdage, men forhindrer ikke skærmoptagelse eller kopiering.

## Teknologi og arkitektur

Expo/React Native og Expo Router leverer mobilapp og PWA; Express/Node.js leverer REST API og Swagger; PostgreSQL gemmer data; Nodemailer og Mailpit håndterer testmail. Services, repositories/databaseadgang og betalingsgateway er adskilt. Docker Compose kører web, API, database og Mailpit. Native builds er teknisk forberedt, men fysisk iOS/Android-test og publicering er ikke gennemført.

## Tests og dokumentation

```bash
cd backend && npm test
cd ../frontend && npm run typecheck
```

Se `.specify/memory/spec.md`, `plan.md`, `tasks.md`, `spec2.md`, `plan2.md`, `tasks2.md`, `.specify/data-model.md`, `.specify/quickstart2.md` og `docs/test/testrapport.md`. Produktion, rigtige betalinger, offentlig hosting, refusion og et egentligt menusystem er uden for POC'ens omfang.
