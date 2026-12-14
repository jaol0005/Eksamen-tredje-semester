# Data Model: Fase 1 – Frokostbetaling og fælles kerne

**Date**: 2026-12-07 | **Plan**: [plan.md](./memory/plan.md)

Fase 1 ejer de fælles tabeller. Fase 2 ([data-model.md](./data-model.md)) tilføjer
takeaway-tabeller og kolonner, men ændrer ikke betydningen af tabellerne her. Navne i databasen er
engelske. Alle beløb er `integer` i øre, alle tidspunkter `timestamptz` i UTC.

## Brugere og gæstetype

### `users`
| Kolonne | Type | Regel |
|---|---|---|
| `id` | uuid PK | |
| `email` | citext UNIQUE | Login |
| `password_hash` | text | bcrypt |
| `name` | text | |
| `role` | text | `guest` / `staff` / `admin` |
| `default_hub_id` | FK → hubs, NULL | Påkrævet for gæster efter oprettelse (FR-002) |
| `declared_guest_type` | text | `internal` / `external`, default `external` (gæstens angivelse) |
| `confirmed_guest_type` | text | `internal` / `external`, default `external`; prisen følger denne (FR-003) |
| `guest_type_confirmed_by` | text NULL | `email` / `admin` |
| `guest_type_confirmed_at` | timestamptz NULL | |
| `created_at` | timestamptz | |

### `lessees` og `lessee_domains`
| Tabel | Kolonner | Regel |
|---|---|---|
| `lessees` | `id` PK, `name`, `active` | Virksomheder i HUB'erne |
| `lessee_domains` | `id` PK, `lessee_id` FK, `domain` citext UNIQUE | Fx `klp.dk` |

### `email_verifications`
| Kolonne | Type | Regel |
|---|---|---|
| `id` | uuid PK | |
| `user_id` | FK → users | |
| `email` | citext | Skal have et domæne i `lessee_domains` |
| `token_hash` | text UNIQUE | SHA-256 af tokenet; tokenet gemmes ikke |
| `expires_at` | timestamptz | +24 timer |
| `used_at` | timestamptz NULL | Kun én gang |

### `auth_sessions` (fælles web/native session-revokering)
| Kolonne | Type | Regel |
|---|---|---|
| `id` | uuid PK | JWT `jti`; identifikator, ikke en hemmelighed |
| `user_id` | FK → users | |
| `expires_at` | timestamptz | Matcher JWT-udløb |
| `revoked_at` | timestamptz NULL | Sættes ved logout |
| `created_at` | timestamptz | |

Hver beskyttet request validerer JWT og kontrollerer, at sessionen findes, ikke er udløbet og
ikke er tilbagekaldt. Web modtager JWT alene i `__Host-madkastellet_session` (HttpOnly, Secure,
SameSite=Lax, Path=/, intet Domain); native modtager bearer-token og lagrer det i SecureStore.
Webmutationer kræver `X-CSRF-Token` bundet kryptografisk til sessionens `jti` samt valideret
`Origin`. Tokenet til websessionen udleveres aldrig i JSON. Ingen refresh-tokenmekanisme; ved
udløb logger brugeren ind igen. Cookie slettes og session tilbagekaldes ved logout.

## Steder, produkter og priser

| Tabel | Vigtige kolonner | Noter |
|---|---|---|
| `hubs` | `id` PK, `code` UNIQUE (`HUB1`–`HUB3`), `name`, `active` | |
| `outlets` | `id` PK, `hub_id` FK, `name`, `active`; UNIQUE (`hub_id`, `name`) | HUB1: Kantinen, Kayīs, Madboderne; HUB2 og HUB3: Kantinen |
| `products` | `id` PK, `kind` (`lunch`; fase 2 tilføjer `takeaway`), `name`, `description`, `active` | Frokost |
| `prices` | `id` PK, `product_id` FK, `guest_type`, `amount_ore` int > 0, `valid_from`, `valid_to` NULL | EXCLUDE-constraint: ingen overlap pr. (produkt, gæstetype) |
| `staff_outlets` | PK (`user_id`, `outlet_id`) | Bruges først i fase 2 |

## Betaling og frokost

### `payments` (fælles)
| Kolonne | Type | Regel |
|---|---|---|
| `id` | uuid PK | Bruges som `Idempotency-Key` ved charge |
| `user_id` | FK → users | |
| `outlet_id` | FK → outlets | HUB følger af salgsstedet |
| `purpose` | text | `lunch` (fase 2: `takeaway`) |
| `guest_type` | text | Kopi af bekræftet gæstetype ved køb |
| `method` | text | `card` / `apple_pay` / `mobilepay` |
| `method_simulated` | bool | `true`, når wallet er simuleret med testkort (research R2) |
| `amount_ore` | int > 0 | Kopi af prisen ved køb |
| `status` | text | `pending` / `confirmed` / `failed` |
| `failure_reason` | text NULL | `declined` / `cancelled` / `expired` / `amount_mismatch` |
| `gateway` | text | `nets_test` / `fake`; adskiller testkortbetaling og simulation |
| `gateway_payment_id` | text UNIQUE NULL | Nets' `paymentId`; NULL indtil oprettet hos Nets |
| `source` | text | `app` |
| `is_test` | bool | `true` (FR-010) |
| `created_at`, `confirmed_at`, `failed_at` | timestamptz | |

### `lunch_purchases`
| Kolonne | Type | Regel |
|---|---|---|
| `id` | uuid PK | Bruges som `order.reference` hos Nets |
| `payment_id` | FK → payments, UNIQUE | Præcis én betaling pr. køb (FR-009) |
| `product_id` | FK → products | `kind = 'lunch'` |
| `service_date` | date | Dansk dato for købet; visuel billet udløber 10 minutter efter verified `confirmed_at` (FR-016) |

Status, beløb, salgssted og gæstetype læses fra `payments`, så de kun står ét sted (3NF).

### Tilstande (betaling)

```text
pending ──(verify: Nets reserveret, beløb og reference stemmer → charge)──▶ confirmed
   │
   ├──(Nets: afvist)──────────▶ failed / declined
   ├──(Nets: annulleret)──────▶ failed / cancelled
   └──(> 15 min, Nets-annullering verificeret)─────▶ failed / expired
```

- `confirmed` sættes kun af `PaymentService.verify()` efter verificeret charge, beløb/reference og
  i samme transaktion som `onConfirmed`-hooket. Jobbet sætter kun expired efter bekræftet
  annullering; ukendt svar forbliver pending.
- Gæstevisning: `pending` = “Betalingen afventer bekræftelse”; `confirmed` = “Betalt”;
  `failed/declined` = “Betalingen blev afvist”; `failed/cancelled` = “Betalingen blev annulleret”;
  `failed/expired` = “Betalingslinket er udløbet”; `failed/amount_mismatch` = neutral fejltekst
  og kontaktvejledning. Nets-reservation forbliver lokalt `pending`; `confirmed` kræver
  server-side statusopslag, korrekt reference og fuldt `chargedAmount` lig med forventet beløb.
  Timeout/ukendt svar forbliver `pending`; afvist/annulleret/udløbet kræver verificeret
  gatewaytilstand. Klientens retur ændrer aldrig status alene.
- Betalingsskærmen kræver `status = 'confirmed'` og `service_date = dansk dato i dag`.

## Historiske kassedata

Filerne indeholder kun aggregerede tal, så der er tre faktatabeller (research R8).

| Tabel | Kolonner | Nøgle |
|---|---|---|
| `import_runs` | `id` PK, `file_name`, `file_sha256` UNIQUE, `outlet_id` FK, `period_month` date, `imported_at`, `row_count` | Samme fil to gange → afvist uden ændringer |
| `historical_sales` | `id` PK, `import_run_id` FK, `outlet_id` FK, `period_month` date, `plu_code`, `item_name`, `sales_type` (`lunch`/`other`; fase 2: `takeaway`), `guest_type` NULL (`internal`/`external`), `quantity` int, `amount_ore` int, `source` = `import` | UNIQUE (`outlet_id`, `period_month`, `plu_code`) |
| `historical_daily_sales` | `id` PK, `import_run_id` FK, `outlet_id` FK, `sales_date` date, `plu_code`, `sales_type`, `guest_type` NULL, `quantity` | UNIQUE (`outlet_id`, `sales_date`, `plu_code`) |
| `historical_quarter_activity` | `id` PK, `import_run_id` FK, `outlet_id` FK, `period_month` date, `quarter_start_local` time, `transactions` int | UNIQUE (`outlet_id`, `period_month`, `quarter_start_local`) |

PLU 378 → `lunch`/`internal`; PLU 381 → `lunch`/`external`; ellers `other`/NULL.

## Reporting (Tableau, kun læsning)

Skemaet `reporting`; databaserollen `tableau_reader` har `USAGE` og `SELECT` her og ingen adgang
til `public`.

| View | Indhold | Bruges til |
|---|---|---|
| `v_sales` | Én række pr. app-betaling (`confirmed`, `source = 'App'`, `quantity = 1`) og pr. række i `historical_sales` (`source = 'Historisk import'`). Kolonner: `source`, `is_test`, `sales_type`, `hub`, `outlet`, `guest_type`, `payment_method`, `quantity`, `amount_ore`, `amount_dkk`, `period_month`, `sales_date`, `occurred_at_local`. Manglende værdier = "Ukendt". | Visning a, b, c; FR-024 |
| `v_daily_sales` | Antal frokoster pr. HUB, salgssted, dag og kilde (app: betalte; import: `historical_daily_sales`) | FR-029 |
| `v_quarter_activity` | Transaktioner pr. HUB, måned og kvarter 11.00–13.45 (12 kvarterer) | Visning d |
| `v_outlets` | HUB, salgssted og antal salgssteder pr. HUB | Note om HUB1 |

Visningsnavne i Tableau er danske (Kilde, App, Historisk import, Testbetaling), jf. constitution
"Teknologiske rammer".

Fiktive lejere Nordic Demo (`nordic.example`, demo HUB1), Future Design (`futuredesign.example`, demo HUB2) og Urban Solutions (`urbansolutions.example`, demo HUB3) indlæses additivt. Eksisterende lejer-model gemmer ikke HUB-tilknytning; HUB er kun en testvejledning. Produktion kræver faktiske godkendte lejerdata.

## Frokostledsagere og lukketider – feedback 10. december 2026

`outlets.lunch_close` er lokal lukketid. `lunch_purchases` gemmer `internal_count`, `external_count`, de to enhedspriser i øre og `receipt_expires_at` som snapshots; historiske rækker med NULL bevarer den tidligere beregnede gyldighed og én portion med den daværende betalingstype. `reporting.v_sales` opdeler interne og eksterne linjer, `v_daily_sales` summerer portioner, og `v_lunch_transactions` har én række pr. betaling med status og betalingstidspunkt. Sammenlign ikke antal linjer i `v_sales` med antal transaktioner. Historiske priser opdateres ikke.

## Forudbestilling

`payments.request_key` beskytter gentagne forsøg pr. bruger. `lunch_tickets` indeholder én række pr. frokostdato med ordre, dato, start- og sluttid, antal, enhedspriser og dagsbeløb. Den eksisterende betaling gemmer samlet beløb og status. `outlets.lunch_open` og `outlet_closures` beskriver servering og ekstra lukkedage. Rapporteringen bruger betalingsdato og frokostdato særskilt og medtager kun bekræftede betalinger. Gamle betalinger bevarer deres tidligere billet og udløbstid.
