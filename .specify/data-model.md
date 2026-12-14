# Data Model: Fase 2 – Takeaway

**Date**: 2026-12-07 | **Plan**: [plan2.md](./memory/plan2.md)

Navne i databasen er engelske (constitution, Teknologiske rammer). Alle beløb er `integer` i
øre, alle tidspunkter `timestamptz` i UTC. Tabeller markeret *(fælles)* deles med fase 1 og
oprettes kun, hvis de ikke findes.

## Fælles tabeller (bruges af takeaway)

| Tabel | Vigtige kolonner | Noter |
|---|---|---|
| `users` *(fælles)* | `id` PK, `email` UNIQUE, `name`, `role` (`guest`/`staff`/`admin`), `default_hub_id` FK, `declared_guest_type`, `confirmed_guest_type` (`internal`/`external`, default `external`), `guest_type_confirmed_by` (`email`/`admin`/NULL) | Pris følger `confirmed_guest_type` |
| `hubs` *(fælles)* | `id` PK, `code` UNIQUE (`HUB1`–`HUB3`), `name` | |
| `outlets` *(fælles)* | `id` PK, `hub_id` FK, `name`, `active` | Kantinen, Kayīs, Madboderne, … |
| `products` *(fælles)* | `id` PK, `kind` (`lunch`/`takeaway`), `name`, `description`, `active` | Ny kolonne `kind` i fase 2 |
| `prices` *(fælles)* | `id` PK, `product_id` FK, `guest_type`, `amount_ore` int > 0, `valid_from`, `valid_to` NULL | Ingen overlap pr. (produkt, gæstetype) |
| `payments` *(fælles)* | `id` PK, `user_id` FK, `outlet_id` FK, `purpose` (`lunch`/`takeaway`), `guest_type`, `method` (`card`/`apple_pay`/`mobilepay`), `method_simulated` bool, `amount_ore`, `status` (`pending`/`confirmed`/`failed`), `failure_reason` (`declined`/`cancelled`/`expired`/`amount_mismatch`), `gateway` (`nets_test`/`fake`), `gateway_payment_id` UNIQUE, `source` (`app`), `is_test` bool, `created_at`, `confirmed_at` | Én betaling pr. lokal payment; statusregler i fase 1-modellen |
| `staff_outlets` *(fælles)* | PK (`user_id`, `outlet_id`), FK begge | Hvilke salgssteder personale ser |

## Nye tabeller

### `daily_takeaway_menu` (planlagt)

| Kolonne | Type | Regel |
|---|---|---|
| `id` | uuid PK | |
| `hub_id` | FK → hubs | HUB1, HUB2 eller HUB3 |
| `service_date` | date | Dansk kalenderdag; UNIQUE med `hub_id` |
| `name`, `description` | text | Dagens ret; indhold og menukilde er uafklaret |
| `active` | boolean | Bestilling er kun mulig for aktiv menu |

En takeaway-ordre har én ordrelinje med `daily_menu_id`, snapshot af rettens navn,
portionsantal og pris ved bestilling. Kantinens outlet skal høre til den valgte HUB.
Ingen eksisterende database eller migration er ændret.

### `takeaway_settings`
| Kolonne | Type | Regel |
|---|---|---|
| `outlet_id` | PK, FK → outlets | Ét sæt pr. takeaway-salgssted |
| `weekdays` | smallint[] | 1–7 (ISO), fx {1,2,3,4,5} |
| `window_start` / `window_end` | time | Dansk tid; start < slut |
| `slot_minutes` | smallint | 5–60, default 15 |
| `order_cutoff` | time | Default 14:00 |
| `horizon_days` | smallint | 0–14, default 5 |

### `takeaway_orders`
| Kolonne | Type | Regel |
|---|---|---|
| `id` | uuid PK | |
| `user_id` | FK → users | |
| `outlet_id` | FK → outlets | Skal have `takeaway_settings` |
| `pickup_at` | timestamptz | Gyldigt interval (R4) |
| `pickup_date` | date | Dansk dato for `pickup_at` |
| `daily_number` | smallint | UNIQUE (`outlet_id`, `pickup_date`, `daily_number`) → "T-042" |
| `guest_type` | text | Kopi af bekræftet gæstetype ved oprettelse |
| `total_ore` | int | = sum af linjer |
| `status` | text | se tilstande nedenfor |
| `payment_id` | FK → payments, UNIQUE | Præcis én betaling pr. bestilling |
| `source` / `is_test` | text / bool | `app` / `true` |
| `created_at`, `paid_at`, `ready_at`, `handed_out_at`, `closed_at` | timestamptz | |

### `takeaway_order_lines`
| Kolonne | Type | Regel |
|---|---|---|
| `id` | PK | |
| `order_id` | FK → takeaway_orders | |
| `daily_menu_id` | FK → daily_takeaway_menu | Dagens ret for valgt HUB og dato |
| `dish_name_snapshot` | text | Navnet, som gæsten bestilte |
| `quantity` | smallint | 1–20 |
| `unit_price_ore` | int | Kopi af pris ved oprettelse |
| `line_total_ore` | int | `quantity * unit_price_ore` |

UNIQUE (`order_id`): hver bestilling har præcis én ret, men kan indeholde flere portioner.

### `historical_sales` *(fælles, udvides)*
Kolonnen `sales_type` oprettes af fase 1 (`lunch`/`other`, se `data-model-fase1.md`). Fase 2
tilføjer værdien `takeaway` og den nye kolonne `pickup_hub_id` FK NULL (NULL vises som
"Ukendt"). `source = 'import'`.

## Tilstande

**Takeaway-bestilling**

```text
pending_payment ──(Nets verificeret)──▶ paid ──(staff)──▶ ready ──(staff)──▶ handed_out
      │                                  │                  │
      │(afvist/annulleret/udløbet)       └──(dagens afhentning slut, job)──▶ not_collected
      ▼
   failed
```

- Kun `paid`, `ready`, `handed_out` og `not_collected` vises for personalet.
- Visningsnavne for gæsten (spec2 FR-015): `pending_payment` = Afventer betaling, `paid` = Betalt,
  `ready` = Klar til afhentning, `handed_out` = Udleveret, `not_collected` = Ikke afhentet,
  `failed` = Ikke gennemført.
- `handed_out` kan kun sættes fra `paid` eller `ready`, med `UPDATE … WHERE status IN (…)`;
  0 rækker → 409 "Allerede udleveret".

**Betaling** (fælles): `pending → confirmed | failed`; `payments.failure_reason` har værdierne
`declined`, `cancelled`, `expired` eller `amount_mismatch` som defineret i fase 1. `takeaway_orders.status`
er ordreflow; OpenAPI returnerer separat `paymentStatus` og `failureReason`. `paid` sættes kun i
samme transaktion, hvor backend har verificeret Nets-status, beløb og reference. Return-link alene
er aldrig bevis på betaling.

## Valideringsregler (fra spec)

- Præcis én linje for dagens ret i valgt HUB; højst 20 portioner pr. bestilling (spec2,
  Assumptions). Grænsen ligger i koden og er ikke stamdata.
- Ukendte felter i request giver 400 (pris, gæstetype, beløb).
- `pickup_at` skal være et interval fra `takeaway_settings`, i fremtiden, før fristen for dagen og
  inden for horisonten.

## Reporting (Tableau, kun læsning)

`reporting.v_sales` (view) samler `payments`/`takeaway_orders` (source = App) og
`historical_sales` (source = Historisk import) med kolonnerne: `source`, `is_test`, `sales_type`,
`hub`, `outlet`, `guest_type`, `payment_method`, `amount_ore`, `quantity`, `ordered_at_local`,
`pickup_at_local`, `status`. Manglende værdier vises som "Ukendt".

## Virksomhedsafklaring 10. december 2026

Planlagt model: én menu for dagens ret pr. HUB og dato, med navne-/beskrivelsessnapshot på ordrelinjen. Bestillingen har præcis én linje og et portionsantal; afhentningssted er kantinen i den valgte HUB. Der kræves ikke et produktkatalog til gæsten. Pris og frister er foreløbige antagelser og skal afklares. Ingen migration er kørt.

## Takeaway-POC – tilføjelse 11. december 2026

`takeaway_settings` har én konfigurerbar demonstrationsret, ørepris, tidsinterval, slotlængde og frist pr. HUB. `takeaway_orders` gemmer unikt betalings-id, ejer, HUB, ordrenummer, snapshots af ret, antal og enhedspris, total, afhentningstid og ordrestatus (`pending`, `paid`, `ready`, `collected`, `failed`). `payments.purpose` adskiller frokost og takeaway; betalingen har status uafhængigt af produktionsstatus. `reporting.v_takeaway_orders` indeholder separate transaktioner og portionsantal og kan sammenstilles med frokostdata. Alle tider lagres med tidszone; lokal kalender bruger Europe/Copenhagen. Migration 006 bevarer eksisterende historik.

En kombineret bestilling anvender samme `payments.id` på én `lunch_purchases` og én `takeaway_orders`; betalingens `amount_ore` er den samlede pris, mens frokostbilletter og takeaway-ordren gemmer hver sin pris og historiske enhedspriser. Én betaling er én transaktion. Frokost- og takeaway-linjer skal summeres separat uden at summere betalingens total igen.
