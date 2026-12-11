# Research: Fase 1 – Frokostbetaling

**Date**: 2026-12-08 | **Plan**: [plan.md](./memory/plan.md)

Hver beslutning har formen Decision / Rationale / Alternatives considered. Fase 2's
[research.md](./research.md) bygger på de samme beslutninger om Nets (R1, R2), som ejes her.

## R1. Betalingsintegration: Nets Easy (Nexi Checkout) testmiljø

- **Decision**: Nexi Checkout Payment API v1 anvendes på `https://test.api.dibspayment.eu`.
  Opret via `POST /v1/payments` med beløb i mindste valutaenhed (DKK øre), lokal reference,
  `HostedPaymentPage`, fast HTTPS `returnUrl` og webhook. Backend bruger
  `GET /v1/payments/{paymentId}` til `summary.reservedAmount`, `chargedAmount`, `cancelledAmount`
  og reference. Reservation er lokalt `pending`; charge foretages via
  `POST /v1/payments/{id}/charges` med stabil `Idempotency-Key`, og først verificeret fuldt
  `chargedAmount` lig forventet beløb + reference kan sætte `confirmed`. Test API-secret sendes
  kun fra backend i `Authorization`-headeren (uden Bearer-scheme). Webhookets `authorization`
  kontrolleres før brug; webhookpayload er alene signal, og backend henter status hos Nexi.
- **Rationale**: Constitution kræver Nets testmiljø bag et adapter-interface. Den hostede side
  betyder, at vores server aldrig ser kortdata (C7, FR-010).
- **Alternatives considered**: Indlejret checkout (Checkout.js) – mere frontend-arbejde og sværere
  i en PWA på iPhone. Stole på webhook-indholdet eller på klientens "betaling gennemført" –
  opfylder ikke C2 og FR-007.
- **Fejl/idempotens**: Webhooks leveres mindst én gang, kan være dubleret/ude af rækkefølge og
  kræver HTTP 200 inden 10 sekunder over HTTPS. `GET`-opslag er ratebegrænset til 30 pr.
  betaling/time, så klienten poller kun vores API. Brug `Idempotency-Key` på charge. Nexi-doku-
  mentationen gennemgået her bekræfter ikke idempotens for timeout ved `POST /v1/payments`;
  opret-timeout forbliver ukendt/pending og afstemmes før et nyt oprettelsesforsøg.
- **Status 2026-12-09**: Nexi-testkonto er oprettet, og den lokale `.env` har et udfyldt
  `NETS_API_SECRET`-felt; værdien er ikke vist eller valideret med et faktisk API-kald.
  `NETS_CHECKOUT_KEY` er ikke nødvendigt for HostedPaymentPage (det bruges ved embedded
  Checkout.js) og sendes ikke til frontend. Lokal webhook-Authorization er genereret særskilt.
  HTTPS-retur/webhook-host og testkortbetaling er endnu ikke afprøvet. Return-URL skal matche
  HTTPS/protokol og FQDN nøjagtigt. Hosted checkout betyder, at backend ikke modtager kortdata.
- **Officielle kilder, gennemgået 2026-12-09**: [Payment API](https://developer.nexigroup.com/nexi-checkout/en-EU/api/payment-v1/),
  [API base URLs](https://developer.nexigroup.com/nexi-checkout/en-EU/api/),
  [Hosted integration](https://developer.nexigroup.com/nexi-checkout/en-EU/docs/web-integration/integrate-checkout-on-your-website-hosted/),
  [Test environment](https://developer.nexigroup.com/nexi-checkout/en-EU/docs/test-environment/),
  [Webhooks](https://developer.nexigroup.com/nexi-checkout/en-EU/api/webhooks/),
  [Webhook guide](https://developer.nexigroup.com/nexi-checkout/en-EU/docs/track-events-using-webhooks/).

## R2. Kort, Apple Pay og MobilePay (C7, FR-012)

| Metode | Nets testmiljø | Simulation | Senere |
|---|---|---|---|
| Kort | Hosted Payment Page med testkort, når kontoen er sat op | `FakePaymentGateway` til test/offline-demo | Produktion kræver aftale; uden for projektet |
| MobilePay | Kun hvis virksomhed/udbyder aktiverer | Kun eksplicit mærket FakePaymentGateway-flow | Mulig efter aktivering |
| Apple Pay | Ikke forudsat eller leverance | Kun eksplicit mærket FakePaymentGateway-flow | Mulig efter aktivering |

- **Decision**: Nets-testkort er den eneste eksterne testgatewaybetaling i scope. Wallet-metoder
  er arkitektonisk mulige, men hverken Nets-betaling eller wallet-simulation er implicit aktiveret.
  `gateway=nets_test|fake` skelner gateway; `method_simulated=true` gælder kun eksplicit
  simulerede wallet-metoder.
- **Rationale**: Den hostede side gør, at appen ikke skal ændres, hvis wallets aktiveres senere.
- **Alternatives considered**: Egen mock-side for alle metoder – demonstrerer ikke Nets.

## R3. Pris og gæstetype

- **Decision**: `catalog.priceFor(productId, guestType, at)` finder prisen i `prices` for den
  bekræftede gæstetype, gyldig på købstidspunktet. Beløb og gæstetype kopieres til `payments`.
  Request-skemaer er zod `strict()`, så `price`, `amount` og `guestType` giver 400 med en dansk
  besked. Seed: Frokost intern 3.095 øre, ekstern 6.190 øre (Prisoversigt.xlsx).
- **Rationale**: C5, C7, FR-004, FR-021. En 400 er lettere at teste end at ignorere felterne
  stiltiende; spec US3 scenarie 4 ("ignoreres") er opfyldt, fordi prisen aldrig beregnes ud fra dem.
- **Alternatives considered**: Pris i frontenden – strider mod C5.

## R4. Dagens visuelle udtryk (FR-013–FR-015, C3)

- **Decision**: `lib/daily-theme.js` beregner `HMAC-SHA256(DAILY_THEME_SECRET, 'YYYY-MM-DD')` for
  den danske dato og bruger bytes til at vælge (a) én af 12 farvepaletter med 3 farver og god
  kontrast, (b) ét af 24 symboler (fx stjerne, blad, bølge), (c) et mønster-seed. To på hinanden
  følgende dage får aldrig samme palet (hvis HMAC giver samme, tages den næste). Skærmen
  animerer mønsteret langsomt, viser et ur med sekunder og en ringeffekt ved berøring.
- **Rationale**: Et udtryk, der kræver en hemmelig nøgle, kan ikke forberedes på forhånd, og et
  stillestående skærmbillede har hverken bevægelse, ur eller berøringseffekt. Skærmbilleder fra
  samme dag kan stadig kopieres; det er en kendt begrænsning (spec, Edge Cases).
- **Alternatives considered**: Farve efter ugedag – kan forudsiges og gentages hver uge.
  QR-kode – ude af scope i 2.0.0. Signeret token på skærmen – kræver en scanner for at give værdi.

## R5. Fra Nets tilbage til betalingsskærmen (FR-006, FR-007)

- **Decision**: En fast HTTPS return URL på virksomhedens domæne fører til PWA eller verificeret
  Universal/App Link (Expo Router). Den indeholder alene purchase-id, ikke token eller vilkårlig
  redirect. Klienten kalder vores verify-endpoint én gang; backend verificerer hos Nexi og klienten
  poller derefter vores API med begrænset/backoff interval. Native resume bruger samme API.
- **Rationale**: Holder flowet på 3 trin (FR-006), respekterer Nexis GET-rategrænse og bekræfter
  først efter backendens verificering (FR-007). Statusopslaget er det kald, k6 måler (FR-020).
- **Alternatives considered**: WebSocket/SSE – ekstra infrastruktur til et kort vindue.

## R6. Afventende betalinger og nye forsøg (FR-008, FR-011, US1 scenarie 5)

- **Decision**: Har gæsten en `pending` frokostbetaling fra de sidste 15 minutter til samme
  salgssted, returnerer `POST /api/lunch/purchases` den eksisterende betaling og `checkoutUrl`
  (200) i stedet for at oprette en ny. Et job hvert 5. minut annullerer `pending` betalinger ældre
  end 15 minutter hos Nets og sætter `failed`/`expired`. En sen bekræftelse af en udløbet
  betaling annulleres eller refunderes hos Nets og logges. Jobbet er idempotent og deles med fase 2.
- **Rationale**: Gæsten trækkes ikke to gange ved et nyt forsøg, og der opstår ingen ugyldig
  betaling (C2, C10).
- **Alternatives considered**: Altid ny betaling – risiko for to reservationer.

## R7. Belastningstest (FR-020, C4)

- **Decision**: `load/k6/lunch.js` kører 5 minutter med konstant ankomstrate på 30 køb/min
  (over 2 × 11 tx/min fra kassedata kl. 11.30–11.44), hver iteration: login (genbrugt token) →
  menu → opret køb → verify (mod `FakePaymentGateway`) → 3 statusopslag → kvittering. Tærskel:
  `http_req_duration{name:status}` p95 < 2000 ms. Kører som `docker compose --profile load run k6`.
- **Rationale**: Måler vores egne API-kald; Nets' svartid måles separat i demoforløbet.
- **Alternatives considered**: Belastning mod Nets testmiljø – ikke meningsfuldt.

## R8. Import af kassedata (FR-026, FR-027, KD)

- **Decision**: `ExcelExportImportAdapter` (exceljs) læser tre ark pr. fil: *PLU rapport Total*
  (antal og beløb inkl. moms pr. vare for måneden), *PLU rapport Total (2)* (antal pr. vare pr.
  dag) og *Time rapport* (transaktioner pr. kvarter for måneden). HUB, salgssted og måned udledes
  af filnavnet. PLU 378 = frokost intern, PLU 381 = frokost ekstern; øvrige varer `other`.
  Data gemmes i aggregeret form (måned, dag, kvarter), fordi filerne ikke har enkelttransaktioner.
  Kvarterer gemmes som dansk klokkeslæt pr. måned.
- **Afstemning**: September 2026: 25.458 frokoster og 81.367.550 øre (813.675,50 kr.) på tværs af
  de fem salgssteder; oktober 23.558 frokoster (gruppens analyse i `analyse/salg.csv`).
- **Rationale**: Matcher filernes struktur og gruppens tidligere analyse (`analyse/parse.py`).
  Idempotens via filens SHA-256 og UNIQUE-nøgler.
- **Alternatives considered**: Konvertering til CSV i hånden – et manuelt trin (C5).

## R9. Tableau (FR-027, FR-028)

- **Decision**: Tableau Desktop forbinder direkte til PostgreSQL som `tableau_reader` (kun
  `SELECT` på `reporting`). Dashboardet gemmes som `tableau/madkastellet.twb` med visning a–d.
  Som reserve kan `reporting.v_sales` eksporteres til CSV med `\copy`.
- **Rationale**: Ingen manuel bearbejdning, og Tableau kan ikke skrive (C5, C6).
- **Alternatives considered**: Rapporter i appen – ude af scope (FR-023).

## R10. Verificering af lejermail (FR-003)

- **Decision**: Engangslink med 32 tilfældige bytes, gemt som SHA-256-hash med udløb efter 24 timer
  og kun brugbart én gang. `MailSender`-adapter med SMTP; i udvikling og demo sendes til Mailpit
  (`mail`-service i Compose, web-UI på port 8025). Kun domæner i `lessee_domains` accepteres.
- **Rationale**: Gæsten kan ikke selv gøre sig intern (C7), og der logges ingen tokens.
- **Alternatives considered**: Kun admin-bekræftelse – spec kræver begge veje. Kode i loggen –
  strider mod C7.

## R11. Demo på iPhone (FR-018, C10)

- **Decision**: PWA'en serveres af `web` og kalder API'et via samme origin (`/api` proxies til
  `api`). Til demoen bruges en HTTPS-tunnel (fx Cloudflare Tunnel) eller en maskine på samme
  netværk, så iPhone kan nå appen, og Nets kan sende gæsten tilbage. `PUBLIC_WEB_URL` sættes i
  `.env`. Opsætningen afprøves på fremvisningsnetværket senest 14/12.
- **Rationale**: C10 kræver demoen afprøvet på de rigtige enheder og netværk; HTTPS kræves for
  service worker og for webhooks.
- **Alternatives considered**: Expo Go-app – constitution kræver browser-PWA.

## R12. Autentificering på web og native (FR-001, FR-033–FR-038, C7, princip 12)

- **Decision**: Fælles JWT-identitet/RBAC, men platformstilpasset transport. Native får bearer-token
  og lagrer det i Expo SecureStore. Web får kun `__Host-madkastellet_session`-cookie
  (`HttpOnly; Secure; SameSite=Lax; Path=/`, uden Domain); JavaScript får aldrig JWT. Webmutationer
  kræver sessionbundet `X-CSRF-Token` og kontrolleret `Origin`. JWT `jti` svarer til en
  `auth_sessions`-række, kontrolleret på beskyttede requests og tilbagekaldt ved logout. Ved udløb
  logger brugeren ind igen; der bygges ikke refresh-tokenflow.
- **Rationale**: HttpOnly beskytter mod direkte tokenlæsning fra JavaScript; `__Host-` begrænser
  cookie-scope. Lax tillader top-level GET-retur fra hosted checkout, mens CSRF-token og Origin-
  kontrol beskytter cookie-autentificerede mutationer. Fælles RBAC og sessionsrevokering virker på
  alle platforme uden separat refresh-infrastruktur.
- **Alternatives considered**: Bearer-JWT i `localStorage` – udsat for læsning ved XSS. Cookie
  uden CSRF-beskyttelse – utilstrækkelig. Opaque sessions plus refresh-/rotationstjeneste – mere
  kompleksitet uden et nuværende krav.
- **Kontrakt**: OpenAPI angiver `cookieAuth` + `csrfToken` eller `bearerAuth`; web login/register
  returnerer bruger + CSRF-token og Set-Cookie uden JWT, native returnerer bruger + token.
  `/auth/csrf` henter web-CSRF-token, `/auth/logout` tilbagekalder session. Rollekrav forbliver
  fælles 401/403.
- **Kilder**: [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html),
  [OWASP CSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html),
  [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/).

## R13. Native og webretur, samme API (FR-033–FR-038)

- **Decision**: Expo Router håndterer HTTPS Universal Links/App Links; web/PWA håndterer retur på
  samme domæne. App-resume henter ordrestatus fra vores API; callback-id er ikke credential eller
  betalingsbevis. EAS-profiler og app-identifikatorer konfigureres, men builds og storepublicering
  udføres ikke i eksamensprojektet. API-base-URL konfigureres per platform/miljø.
- **Uafklaret**: Apple AASA/Android `assetlinks.json`, HTTPS-domæne og eventuelle Nets-krav skal
  sættes op og testes i virksomhedens miljø. Expo-kilder: [Linking overview](https://docs.expo.dev/linking/overview/),
  [Linking into your app](https://docs.expo.dev/linking/into-your-app/).

## Betalingsstatusmapping (fælles, FR-008–FR-012)

| Providerobservation | Backend/database | UI dansk |
|---|---|---|
| Checkout oprettet, reserveret, åbent eller status usikker/timeout | `pending`, ingen failureReason | Betalingen afventer bekræftelse |
| Verificeret korrekt reference + fuldt `chargedAmount` = forventet beløb | `confirmed` | Betalt |
| Verificeret afvist | `failed` + `declined` | Betalingen blev afvist |
| Verificeret annulleret uden charge | `failed` + `cancelled` | Betalingen blev annulleret |
| Udløb/annullering verificeret efter lokal tidsgrænse | `failed` + `expired` | Betalingslinket er udløbet |
| Beløb/reference stemmer ikke | Ikke `confirmed`; `failed` + `amount_mismatch` eller manuel afstemning | Neutral fejltekst og kontaktvejledning |

`cancelUrl` og klientens retur er navigation, ikke statusbevis. Unknown charge-result forbliver
pending til backendafstemning. Wallets er fremtidige muligheder; Nets-test og Fake er synlige som
`paymentGateway=nets_test|fake`.

## Testkort (kildeeksempler, ikke udførte projektbetalinger)

Nexis offentliggjorte Visa-kort: `4268270087374847` godkendes; `4925000000000087` afviser
reservation; `4925000000000079` kan afvise ikke-gentagen charge, når `charge=false`. Udløb skal
ligge fremme og CVC kan være vilkårlig trecifret værdi. Det er kildedata, ikke afprøvet med
projektets konto. Faktisk gennemført testkortbetaling kræver merchant testnøgle og dokumentation
efter afprøvning. Kilde: [Nexi test card processing](https://developer.nexigroup.com/nexi-checkout/en-EU/docs/test-card-processing/).

## Opdatering 10. december 2026: Embedded Checkout

Kena-branchens dokumenterede localhost-test og Nexis officielle Embedded Checkout-dokumentation bruges som reference. Fase 1 bruger Nets test-Checkout.js indlejret på `localhost:8080`; webhook udelades lokalt og kan konfigureres ved HTTPS. Checkout Key er offentlig og sendes kun til ejeren af et afventende køb. Secret Key bliver på serveren. `payment-completed` er kun et signal til serververificering. Den lokale integration er ikke verificeret med en faktisk Nets-betaling endnu.
