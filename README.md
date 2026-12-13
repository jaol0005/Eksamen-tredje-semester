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

### Valgfri mobiltest på privat Wi-Fi

Localhost er standarden og kræver ingen ekstra indstillinger. Til mobiltest skal computeren og iPhone være på samme private Wi-Fi. Find computerens private IPv4-adresse i netværksindstillingerne (på mange Mac-computere kan `ipconfig getifaddr en0` vise den). Brug den adresse i `.env`, eksempelvis:

```dotenv
LAN_WEB_HOST=192.168.0.38
WEB_BIND_ADDRESS=192.168.0.38
WEB_ORIGIN=http://localhost:8080,http://192.168.0.38:8080
PUBLIC_WEB_URL=http://localhost:8080
NODE_ENV=development
PAYMENT_GATEWAY=nets_test
```

Erstat begge forekomster af `192.168.0.38` med den private IPv4-adresse på den pågældende gruppemedlems computer. `LAN_WEB_HOST` og `WEB_BIND_ADDRESS` skal være samme private IPv4-adresse. Genbyg og genstart kun web og API med `docker compose up -d --build --force-recreate web api`. Åbn `http://<LAN_WEB_HOST>:8080` i Safari på iPhone, og vælg Del → Føj til hjemmeskærm for at installere PWA'en. Den manuelle test af den installerede PWA på iPhone er gennemført. Hvis IP-adressen ændres, opdater `.env` og genopret web/API.

Database og Mailpit er fortsat bundet til loopback. Login, CSRF, rollebaseret adgangskontrol og serverbaseret betalingsverificering er aktive. LAN-HTTP accepteres kun for en eksplicit konfigureret privat RFC 1918 IPv4-adresse i development med `PAYMENT_GATEWAY=nets_test`; localhost forbliver standard. Brug kun fiktive testkonti, Nets Sandbox og et betroet privat net.

### Nets Embedded Checkout og Hosted Checkout

På localhost bruges Nets **Embedded Checkout**, hvor testbetalingssiden indlejres i appens checkout-side. Ved adgang via den konfigurerede lokale Wi-Fi-adresse bruges Nets **Hosted Checkout**: browseren går til Nets' hostede Sandbox-betalingsside og returnerer derefter til appens lokale returadresse. Begge flows bruger udelukkende Nets Sandbox, og backenden verificerer betalingsstatus, ordre, valuta og beløb før kvittering eller billet udstedes. Hosted Checkout er manuelt afprøvet i den installerede iPhone-PWA. Betalingsgatewayen vælger flow ud fra den tilladte origin; lokal IP i URL'en alene giver ikke adgang.

Lokal HTTP er kun en udviklingsgenvej: netværkstrafikken og sessionen er ikke krypteret, og en vilkårlig IP-origin er ikke et sikkert browser-origin. PWA- og service-worker-adfærd kan derfor variere mellem enheder og OS-versioner, selvom den konkrete iPhone-test er bestået. Ingen HTTP-, browser- eller Nets-kontroller omgås. En fremtidig produktionsløsning skal anvende en offentligt tilgængelig HTTPS-origin med gyldigt certifikat, Secure/HttpOnly-cookies, streng Origin/CSRF-kontrol, sikret reverse proxy og en formelt konfigureret Nets-integration. LAN-HTTP-undtagelsen afvises uden for development.

Seed opretter fiktive testkonti ved første opstart. Log ind med `personale@demo.local` eller `admin@demo.local` og den lokale værdi af `DEMO_PASSWORD`; åbn derefter køkkenoversigten. Testgæster er `gaest@demo.local` og `intern@demo.local`. Registrér eventuelt en ny gæst med et af de fiktive domæner nedenfor, og åbn verificeringslinket i Mailpit. Skift ikke databaseadgangskoden i `.env` for en eksisterende database uden samtidig at ændre databasebrugerens adgangskode.

Projektets Compose-volume bevarer data ved genstart. Brug ikke `docker compose down -v`, hvis data skal bevares. Seed er kun beregnet til lokal udvikling.

## Betaling

`PAYMENT_GATEWAY=fake` simulerer betaling uden kortoplysninger og uden Nets-nøgler. Til Nets Sandbox: indsæt egne testnøgler i `.env` som `NETS_API_SECRET` og `NETS_CHECKOUT_KEY`, og sæt `PAYMENT_GATEWAY=nets_test`. For localhost behold `PUBLIC_WEB_URL=http://localhost:8080` og `WEB_ORIGIN=http://localhost:8080`; tilføj kun LAN-origin efter instruktionen ovenfor. Genopret API-containeren efter ændring af API-indstillinger. API-adressen er fast begrænset til `https://test.api.dibspayment.eu`. Brug kun officielle testkort; aldrig rigtige kortoplysninger. Offentlig webhook eller tunnel er ikke nødvendig lokalt. Checkout-nøglen anvendes af Nets' checkout, mens API-hemmeligheden bliver på serveren. Del aldrig `.env` eller personlige nøgler.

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
