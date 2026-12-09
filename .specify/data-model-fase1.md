# Data Model: Fase 1 – Frokostbetaling og fælles kerne

**Date**: 2026-12-09 | **Plan**: [plan.md](./memory/plan.md) | **Spec**: [spec.md](./memory/spec.md)

Fase 1 ejer de fælles tabeller. Fase 2 tilføjer takeaway-tabeller og nye værdier, men ændrer ikke
betydningen af tabellerne her. Navnene følger spec'ens Key Entities (`Tenant`, `SalesPoint`
osv.). Fase 2's datamodel ([data-model.md](./data-model.md), 2026-12-09) bygger på tabellerne her.

**Fælles regler** (C9):

- Alle tabeller har en primærnøgle (`uuid`, `gen_random_uuid()`, medmindre andet står).
- Relationer håndhæves med foreign keys (`ON DELETE RESTRICT`). Stamdata deaktiveres med `active`
  og slettes ikke, så tidligere betalinger bevares (FR-026).
- Beløb er `integer` i øre med `CHECK (… > 0)`.
- Tidspunkter er `timestamptz` i UTC. Danske datoer udledes med `AT TIME ZONE
  'Europe/Copenhagen'` (FR-030).
- Enum-værdier er `text` med `CHECK`. De danske visningsnavne står i reporting-views og i appen.
- Skemaet oprettes af versionerede migrationer (`node-pg-migrate`) i `backend/migrations/`.
- Udvidelser: `pgcrypto` (uuid), `citext` (mails og domæner) og `btree_gist` (prisperioder).

## Brugere, lejere og gæstetype

### `users` (`User`)

| Kolonne | Type | Regel |
|---|---|---|
| `id` | uuid PK | |
| `email` | citext NOT NULL UNIQUE | Login-mail (FR-001) |
| `password_hash` | text NOT NULL | bcrypt |
| `name` | text NOT NULL | |
| `role` | text NOT NULL | `guest` / `staff` / `admin` (FR-003) |
| `default_hub_id` | uuid NULL FK → `hubs` | Kræves af appen før første køb (FR-002) |
| `declared_guest_type` | text NOT NULL DEFAULT `external` | `internal` / `external`; gæstens egen angivelse |
| `confirmed_guest_type` | text NOT NULL DEFAULT `external` | `internal` / `external`; prisen følger denne (FR-005) |
| `guest_type_confirmed_by` | text NULL | `work_email` / `admin` |
| `guest_type_confirmed_at` | timestamptz NULL | |
| `work_email` | citext NULL | Arbejdsmail, adskilt fra login-mailen (FR-005a) |
| `work_email_verified_at` | timestamptz NULL | |
| `created_at`, `updated_at` | timestamptz NOT NULL | |

- `CHECK ((confirmed_guest_type = 'internal') = (guest_type_confirmed_by IS NOT NULL))`
- `CHECK (work_email_verified_at IS NULL OR work_email IS NOT NULL)`
- Partielt unikt indeks: `UNIQUE (work_email) WHERE work_email_verified_at IS NOT NULL`. En
  arbejdsmail kan kun være verificeret på én konto ad gangen (FR-005a, US3 scenarie 5).
- Når gæsten ændrer `work_email`, nulstilles `work_email_verified_at`. Var bekræftelsen sket med
  `work_email`, sættes gæsten tilbage til `external`.
- Hvilken lejer arbejdsmailen hører til, gemmes ikke. Det udledes af domænet, så det kun står ét
  sted (3NF).

### `tenants` (`Tenant`) og `tenant_email_domains` (`TenantEmailDomain`)

| Tabel | Kolonner | Regel |
|---|---|---|
| `tenants` | `id` PK, `name` text UNIQUE, `active` bool | Virksomheder i HUB'erne |
| `tenant_email_domains` | `id` PK, `tenant_id` FK → `tenants`, `domain` citext UNIQUE | Fx `nordlys.test`. Kun små bogstaver, uden `@` |

### `email_verifications` (`EmailVerification`)

| Kolonne | Type | Regel |
|---|---|---|
| `id` | uuid PK | |
| `user_id` | uuid FK → `users` | |
| `email` | citext NOT NULL | Arbejdsmailen, linket blev sendt til |
| `token_hash` | text NOT NULL UNIQUE | SHA-256 af tokenet; selve tokenet gemmes ikke |
| `expires_at` | timestamptz NOT NULL | `created_at` + 24 timer |
| `used_at` | timestamptz NULL | Sat ved brug; linket virker kun én gang |
| `created_at` | timestamptz NOT NULL | |

Et link virker kun, hvis `used_at IS NULL`, `expires_at > now()` og `email` stadig er brugerens
`work_email` (ellers 410, US3 scenarie 6).

## Steder, produkter og priser

| Tabel | Kolonner | Regel |
|---|---|---|
| `hubs` (`Hub`) | `id` PK, `code` text UNIQUE (`HUB1`–`HUB3`), `name`, `active` | |
| `sales_points` (`SalesPoint`) | `id` PK, `hub_id` FK → `hubs`, `name`, `pos_name` text UNIQUE, `active`; UNIQUE (`hub_id`, `name`) | Separat entitet (C9). `pos_name` er navnet i kassefilernes filnavn, fx `HUB1 Kantinen` |
| `products` (`Product`) | `id` PK, `kind` text (`lunch`; fase 2 tilføjer `takeaway`), `name`, `description`, `active` | Seed: Frokost |
| `prices` (`Price`) | `id` PK, `product_id` FK → `products`, `guest_type` (`internal`/`external`), `amount_ore` int > 0, `valid_from` timestamptz, `valid_to` timestamptz NULL | `EXCLUDE USING gist (product_id WITH =, guest_type WITH =, tstzrange(valid_from, valid_to) WITH &&)`: ingen overlappende perioder |

Seed (C10): HUB1 med Kantinen, Kayīs og Madboderne, HUB2 og HUB3 med hver én kantine; Frokost
med intern 3.095 øre og ekstern 6.190 øre; to lejere med hvert sit `.test`-domæne. En ny pris
oprettes ved at lukke den gældende (`valid_to = now()`) og indsætte en ny i samme transaktion.

## Betalinger

### `payments` (`Payment`)

| Kolonne | Type | Regel |
|---|---|---|
| `id` | uuid PK | Sendes som `order.reference` og `Idempotency-Key` til Nets |
| `user_id` | uuid NOT NULL FK → `users` | |
| `sales_point_id` | uuid NOT NULL FK → `sales_points` | HUB følger af salgsstedet (3NF) |
| `purpose` | text NOT NULL | `lunch` (fase 2 tilføjer `takeaway`) |
| `guest_type` | text NOT NULL | `internal` / `external`; låst ved oprettelsen (FR-008) |
| `method` | text NOT NULL | `card` / `mobilepay` / `apple_pay` |
| `channel` | text NOT NULL | `nets_test` / `simulated` (FR-017, FR-029) |
| `amount_ore` | integer NOT NULL > 0 | Låst ved oprettelsen (FR-008) |
| `status` | text NOT NULL DEFAULT `pending` | `pending` / `confirmed` / `declined` / `cancelled` / `expired` |
| `status_reason` | text NULL | Fx `amount_mismatch`, `gateway_cancelled`, `guest_cancelled` |
| `gateway_payment_id` | text NULL | Nets' `paymentId` eller den simulerede gateways id |
| `idempotency_key` | uuid NOT NULL | Fra headeren `Idempotency-Key` |
| `source` | text NOT NULL DEFAULT `app` | `CHECK (source = 'app')`; Kilde som eget felt (C5) |
| `is_test` | boolean NOT NULL DEFAULT true | `CHECK (is_test)`; Testbetaling som eget felt (C5, FR-015) |
| `created_at` | timestamptz NOT NULL | Betalingens tidspunkt (FR-029) |
| `settled_at` | timestamptz NULL | Når status forlod `pending` |

- `UNIQUE (user_id, idempotency_key)`: samme køb to gange giver samme betaling (FR-014).
- `UNIQUE (channel, gateway_payment_id)`
- `CHECK (channel = 'simulated' OR method = 'card' OR method = 'mobilepay')`: Apple Pay er altid
  simuleret.
- Partielt indeks på `(created_at) WHERE status = 'pending'` til afstemningsjobbet.
- Indeks på `(user_id, created_at DESC)` til "Mine køb".

### `payment_confirmations` (`PaymentConfirmation`)

| Kolonne | Type | Regel |
|---|---|---|
| `payment_id` | uuid **PK** FK → `payments` | Højst én bekræftelse pr. betaling (FR-013) |
| `gateway_payment_id` | text NOT NULL | Det id, gatewayen bekræftede |
| `verified_amount_ore` | integer NOT NULL > 0 | Det trukne beløb, gatewayen rapporterede |
| `verified_via` | text NOT NULL | `return` / `webhook` / `status_poll` / `reconcile_job` |
| `confirmed_at` | timestamptz NOT NULL | Bestemmer betalingsdagen (FR-021) |

Rækken indsættes i samme transaktion, som sætter `payments.status = 'confirmed'`. En trigger
afviser en række, hvis `verified_amount_ore` ikke er lig med `payments.amount_ore`.

### `lunch_purchases`

| Kolonne | Type | Regel |
|---|---|---|
| `id` | uuid PK | Købets id i API'et |
| `payment_id` | uuid NOT NULL UNIQUE FK → `payments` | Ét køb pr. betaling, én frokost pr. køb (FR-009) |
| `product_id` | uuid NOT NULL FK → `products` | `kind = 'lunch'` |

Status, beløb, salgssted og gæstetype læses fra `payments`, og betalingsdagen fra
`payment_confirmations.confirmed_at`. Så står de kun ét sted.

### `simulated_gateway_payments`

Den simulerede gateways egen tilstand (R2, R3). Den hører til adapteren og ikke til
forretningslogikken.

| Kolonne | Type | Regel |
|---|---|---|
| `id` | uuid PK | Bruges som `payments.gateway_payment_id` |
| `payment_id` | uuid NOT NULL UNIQUE FK → `payments` | |
| `method` | text NOT NULL | `mobilepay` / `apple_pay` |
| `amount_ore` | integer NOT NULL > 0 | |
| `status` | text NOT NULL | `created` / `authorized` / `charged` / `declined` / `cancelled` |
| `created_at`, `updated_at` | timestamptz NOT NULL | |

Mobilnummeret fra den simulerede MobilePay-skærm valideres, men gemmes ikke (FR-017a).

### Tilstande for en betaling

```text
                 ┌── verify: gatewayen har trukket hele beløbet, reference og beløb stemmer ──▶ confirmed
                 │
pending ─────────┼── gatewayen: afvist, eller beløbet stemmer ikke ──────────────────────────▶ declined
                 ├── gatewayen eller gæsten: annulleret ─────────────────────────────────────▶ cancelled
                 └── over 15 min uden afgørelse (job annullerer reservationen) ───────────────▶ expired
```

- Kun `PaymentService.verify()` kan sætte `confirmed`, og kun samme sted som rækken i
  `payment_confirmations` oprettes.
- Overgange sker med `UPDATE … WHERE id = $1 AND status = 'pending'`, så en afgjort betaling ikke
  skifter igen.
- Visningsnavne: Afventer bekræftelse, Betalt, Afvist, Annulleret, Udløbet.
- Betalingsskærmen kan åbnes, når `status = 'confirmed'` og den danske dato af `confirmed_at` er
  i dag (FR-021).

## Historiske kassedata

Filerne har summerede tal og ingen enkelttransaktioner (FR-031a), så der er tre faktatabeller.
Salgssted og måned står kun i `import_runs` (3NF).

| Tabel | Kolonner | Nøgler og regler |
|---|---|---|
| `pos_items` | `plu_code` text PK, `item_name` text, `sales_type` (`lunch`/`other`; fase 2: `takeaway`), `guest_type` NULL (`internal`/`external`) | Seed: 378 = `lunch`/`internal`, 381 = `lunch`/`external`. Importen tilføjer ukendte PLU'er som `other` |
| `import_runs` (`ImportRun`) | `id` PK, `file_name`, `file_sha256` UNIQUE, `sales_point_id` FK, `period_month` date (1. i måneden), `imported_at`, `monthly_rows`, `daily_rows`, `quarter_rows` | UNIQUE (`sales_point_id`, `period_month`): én fil pr. salgssted og måned |
| `historical_monthly_sales` | `id` PK, `import_run_id` FK, `plu_code` FK → `pos_items`, `quantity` int, `amount_ore` int, `source` DEFAULT `historical_import` | UNIQUE (`import_run_id`, `plu_code`); `CHECK (source = 'historical_import')` |
| `historical_daily_sales` | `id` PK, `import_run_id` FK, `sales_date` date, `plu_code` FK → `pos_items`, `quantity` int | UNIQUE (`import_run_id`, `sales_date`, `plu_code`) |
| `historical_quarter_activity` | `id` PK, `import_run_id` FK, `quarter_start_local` time, `transactions` int | UNIQUE (`import_run_id`, `quarter_start_local`); dansk klokkeslæt |

`HistoricalSale` i spec'en svarer til de tre faktatabeller. Importen skriver aldrig i
`payments`, `payment_confirmations` eller `lunch_purchases` (FR-031).

## Reporting (Tableau, kun læsning)

Skemaet `reporting`. Rollen `tableau_reader` har `USAGE` og `SELECT` her, ingen adgang til
`public` og `default_transaction_read_only = on` (FR-032). Kolonnenavnene er engelske, og
værdierne er de danske visningsnavne.

| View | Indhold | Bruges til |
|---|---|---|
| `v_sales` | Én række pr. bekræftet frokostbetaling (`purpose = 'lunch'`, `quantity = 1`) og pr. række i `historical_monthly_sales`. Kolonner: `source` (App / Historisk import), `is_test` (Ja / Nej), `payment_channel` (Nets testmiljø / Simuleret / Ukendt), `sales_type` (Frokost / Andet), `hub`, `sales_point`, `guest_type` (Intern / Ekstern / Ukendt), `payment_method` (Kort / MobilePay / Apple Pay / Ukendt), `quantity`, `amount_ore`, `amount_dkk`, `period_month`, `sales_date` (NULL for månedstal), `occurred_at_local` (NULL for importerede data) | Visning a, b og c; FR-029 |
| `v_app_payments` | Alle appbetalinger uanset status, med `status` som visningsnavn | FR-029, SC-007 |
| `v_daily_sales` | Antal frokoster pr. HUB, salgssted, dag og kilde (app: bekræftede betalinger med `purpose = 'lunch'`; import: `historical_daily_sales`) | FR-034 |
| `v_quarter_activity` | Transaktioner pr. HUB, salgssted, måned og kvarter med start 11.00–13.45 (12 kvarterer) | Visning d, SC-009 |
| `v_sales_points` | HUB, salgssted og antal salgssteder pr. HUB | Note om HUB1 (FR-033) |

## Afvigelser fra 3. normalform (C9, BØR)

| Kolonne | Hvorfor |
|---|---|
| `payments.guest_type`, `payments.amount_ore` | Kopi fra købstidspunktet. Gæstetype og pris kan ændre sig bagefter, og betalingen skal beholde værdierne (FR-008) |
| `payments.source`, `payments.is_test`, `historical_monthly_sales.source` | Konstante felter med `CHECK`. C5 kræver Kilde og Testbetaling i hvert sit felt |
| `payments.status` sammen med `payment_confirmations` | Status dækker alle tilstande. Bekræftelsen er beviset fra gatewayen. Begge skrives i samme transaktion, og triggeren holder beløbet ens |
