# Data Model: Fase 2 – Takeaway

**Date**: 2026-12-09 | **Plan**: [plan2.md](./memory/plan2.md) | **Spec**: [spec2.md](./memory/spec2.md) |
**Research**: [research.md](./research.md)

Erstatter versionen fra 2026-12-07. Takeaway bygger på fase 1's tabeller i
[data-model-fase1.md](./data-model-fase1.md) og bruger de samme fælles regler: uuid-PK, FK med
`ON DELETE RESTRICT`, beløb som `integer` i øre, tidspunkter som `timestamptz` i UTC,
enum-værdier som `text` med `CHECK` og versionerede migrationer. Navnene følger spec'ens Key
Entities.

Fase 2 har to migrationer efter fase 1's `001`–`005`:

- `006_takeaway.js`: nye værdier i fase 1's tabeller og alle takeaway-tabeller
- `007_takeaway_reporting.js`: views til Tableau

## Ændringer i fase 1's tabeller (kun nye værdier og én ny kolonne)

| Tabel | Ændring | Hvorfor |
|---|---|---|
| `products` | `CHECK (kind IN ('lunch','takeaway'))` | Takeaway-retter er produkter (FR-025). Fase 1 forudser værdien |
| `payments` | `CHECK (purpose IN ('lunch','takeaway'))` | Takeaway betales med samme betaling (FR-002). Fase 1 forudser værdien |
| `pos_items` | `CHECK (sales_type IN ('lunch','other','takeaway'))` og ny kolonne `pickup_hub_id uuid NULL FK → hubs` | Historiske takeaway-salg markeres, og afhentnings-HUB'en udledes af varenavnet (FR-031) |

Betydningen af fase 1's kolonner ændres ikke. Frokost bruger stadig kun PLU 378 og 381.

## Stamdata for takeaway

### `takeaway_pickup_settings` (`TakeawayPickupSettings`)

Én række pr. salgssted, som admin har sat op til takeaway (FR-025, FR-026).

| Kolonne | Type | Regel |
|---|---|---|
| `sales_point_id` | uuid **PK** FK → `sales_points` | |
| `enabled` | boolean NOT NULL DEFAULT false | Takeaway slået til eller fra for salgsstedet (FR-025) |
| `window_start` | time NOT NULL | Dansk klokkeslæt; testdata 15:00 |
| `window_end` | time NOT NULL | Dansk klokkeslæt; testdata 17:00. `CHECK (window_start < window_end)` |
| `slot_minutes` | smallint NOT NULL DEFAULT 15 | `CHECK (slot_minutes IN (5,10,15,20,30,60))` (FR-005) |
| `order_cutoff` | time NOT NULL DEFAULT '14:00' | Frist samme dag. `CHECK (order_cutoff <= window_start)` (FR-006) |
| `horizon_days` | smallint NOT NULL DEFAULT 5 | Åbne dage frem, i dag medregnet. `CHECK (horizon_days BETWEEN 1 AND 14)` (FR-006) |
| `updated_at` | timestamptz NOT NULL | |

Antallet af salgssteder med `enabled = true` pr. HUB er frit (0, 1 eller flere, Clarifications
2026-12-09). En HUB uden et aktivt takeaway-salgssted vises ikke for gæsten (FR-005).

### `takeaway_pickup_weekdays`

| Kolonne | Type | Regel |
|---|---|---|
| `sales_point_id` | uuid FK → `takeaway_pickup_settings` | PK sammen med `iso_weekday` |
| `iso_weekday` | smallint | `CHECK (iso_weekday BETWEEN 1 AND 7)`; 1 = mandag. Testdata 1–5 |

### `takeaway_closed_dates`

| Kolonne | Type | Regel |
|---|---|---|
| `sales_point_id` | uuid FK → `takeaway_pickup_settings` | PK sammen med `closed_date` |
| `closed_date` | date | Dansk dato, fx en helligdag (spec, Assumptions) |
| `note` | text NULL | Fx "2. juledag" |

### `takeaway_offerings` (`TakeawayOffering`)

Hvilke takeaway-retter et salgssted udleverer (FR-025).

| Kolonne | Type | Regel |
|---|---|---|
| `sales_point_id` | uuid FK → `sales_points` | PK sammen med `product_id` |
| `product_id` | uuid FK → `products` | En trigger afviser produkter, hvor `kind <> 'takeaway'` |

### `takeaway_sold_out` (`TakeawaySoldOut`)

| Kolonne | Type | Regel |
|---|---|---|
| `sales_point_id` | uuid FK → `sales_points` | PK sammen med `product_id` og `sold_out_date` |
| `product_id` | uuid FK → `products` | |
| `sold_out_date` | date | Dansk dato |
| `marked_by` | uuid NOT NULL FK → `users` | Personalet, der markerede |
| `marked_at` | timestamptz NOT NULL | |

Markeringen fjernes ved at slette rækken (FR-024). Den gælder kun nye bestillinger.

## Bestillinger

### `takeaway_orders` (`TakeawayOrder`)

| Kolonne | Type | Regel |
|---|---|---|
| `id` | uuid PK | Bestillingens id i API'et |
| `payment_id` | uuid NOT NULL **UNIQUE** FK → `payments` | Præcis én betaling pr. bestilling og omvendt (FR-013) |
| `sales_point_id` | uuid NOT NULL FK → `sales_points` | Afhentningssted. En trigger kræver, at det er lig med `payments.sales_point_id` |
| `pickup_at` | timestamptz NOT NULL | Afhentningstidspunkt i UTC (FR-029) |
| `pickup_date` | date NOT NULL | `GENERATED ALWAYS AS ((pickup_at AT TIME ZONE 'Europe/Copenhagen')::date) STORED` |
| `order_number` | smallint NULL | Sættes ved bekræftelsen (research R4). `CHECK (order_number BETWEEN 1 AND 999)` |
| `fulfilment_status` | text NULL | NULL, `paid`, `ready`, `collected` eller `not_collected` (research R6) |
| `created_at` | timestamptz NOT NULL | Bestillingstidspunkt |

- `UNIQUE (sales_point_id, pickup_date, order_number)`.
- `CHECK ((order_number IS NULL) = (fulfilment_status IS NULL))`: nummer og status sættes samtidig
  i `onConfirmed`.
- Udskudt constraint-trigger (`DEFERRABLE INITIALLY DEFERRED`): `fulfilment_status IS NOT NULL`
  kræver en række i `payment_confirmations` for `payment_id`. Så kan en bestilling ikke nå
  køkkenet uden en bekræftet betaling, heller ikke ved en fejl i koden (C2, C9).
- Partielt indeks `(sales_point_id, pickup_date, pickup_at) WHERE fulfilment_status IS NOT NULL`
  til køkkenets oversigt.
- Partielt indeks `(pickup_date) WHERE fulfilment_status IN ('paid','ready')` til
  "Ikke afhentet"-jobbet.
- Bruger, gæstetype, beløb, metode, kanal, Kilde og Testbetaling læses fra `payments`. Så står
  de kun ét sted (C9).

### `takeaway_order_lines` (`TakeawayOrderLine`)

| Kolonne | Type | Regel |
|---|---|---|
| `id` | uuid PK | |
| `order_id` | uuid NOT NULL FK → `takeaway_orders` | |
| `product_id` | uuid NOT NULL FK → `products` | `kind = 'takeaway'` |
| `quantity` | smallint NOT NULL | `CHECK (quantity BETWEEN 1 AND 20)` |
| `unit_price_ore` | integer NOT NULL | `CHECK (unit_price_ore > 0)`; låst ved oprettelsen (FR-010) |

- `UNIQUE (order_id, product_id)`: en ret står kun én gang pr. bestilling.
- Linjens beløb er `quantity * unit_price_ore` og gemmes ikke.
- Udskudt constraint-trigger (`DEFERRABLE INITIALLY DEFERRED`) ved commit: summen af linjerne er
  lig med `payments.amount_ore`, og det samlede antal er højst 20 (spec, Assumptions).

### `takeaway_status_changes`

Historik over statusskift. Den bruges til fortryd og til udleveringstidspunktet (FR-022, FR-023).

| Kolonne | Type | Regel |
|---|---|---|
| `id` | uuid PK | |
| `order_id` | uuid NOT NULL FK → `takeaway_orders` | |
| `from_status` | text NULL | NULL ved betalingen |
| `to_status` | text NOT NULL | `paid` / `ready` / `collected` / `not_collected` |
| `actor` | text NOT NULL | `staff` eller `system` |
| `actor_user_id` | uuid NULL FK → `users` | Sat, når `actor = 'staff'`. `CHECK ((actor = 'staff') = (actor_user_id IS NOT NULL))` |
| `changed_at` | timestamptz NOT NULL | |
| `undone_at` | timestamptz NULL | Sat, når personalet fortryder skiftet |

- Indeks `(order_id, changed_at DESC)`.
- Udleveringstidspunktet er `changed_at` for den seneste aktive hændelse med `to_status =
  'collected'`.

### `takeaway_order_counters`

| Kolonne | Type | Regel |
|---|---|---|
| `sales_point_id` | uuid FK → `sales_points` | PK sammen med `pickup_date` |
| `pickup_date` | date | |
| `last_number` | smallint NOT NULL | Det seneste tildelte ordrenummer (research R4) |

## Tilstande

**Betaling** (fase 1, uændret): `pending → confirmed | declined | cancelled | expired`.

**Takeaway-bestilling** (status i API'et, udledt som i research R6):

```text
awaiting_payment ──(verify bekræfter; onConfirmed)──▶ paid ──(Klar)──▶ ready
      │                                                 │                │
      │ (afvist, annulleret, udløbet)                   └──(Udleveret)───┴──(Udleveret)──▶ collected
      ▼                                                 │                │
   failed                                               └──(kl. 00.00 dansk tid, job)────┴──▶ not_collected
```

| Overgang | Hvem | Betingelse | Ellers |
|---|---|---|---|
| NULL → `paid` | `onConfirmed` | I samme transaktion som bekræftelsen | Hele bekræftelsen rulles tilbage |
| `paid` → `ready` | Personale | – | `ready` igen: 200 uden ændring. Andre: 409 `INVALID_STATUS_CHANGE` |
| `paid`/`ready` → `collected` | Personale | `pickup_date` = i dag | `collected`: 409 `ALREADY_COLLECTED`. En tidligere dag: 409 `PICKUP_DAY_OVER` |
| Fortryd | Personale | Den seneste aktive hændelse fra personalet; `pickup_date` = i dag | 409 `NOTHING_TO_UNDO` eller `PICKUP_DAY_OVER` |
| `paid`/`ready` → `not_collected` | Job | `pickup_date` < i dag | – |

Visningsnavne: Afventer betaling, Betalt, Klar til afhentning, Udleveret, Ikke afhentet, Ikke
gennemført (FR-017). Køkkenet ser kun bestillinger med `fulfilment_status IS NOT NULL` (FR-019).

## Valideringsregler (fra spec'en)

| Regel | Hvor | FR |
|---|---|---|
| Ukendte felter, fx `price`, `amountOre`, `guestType`, `unitPriceOre` → 400 | zod `strict()` | FR-010 |
| 1–20 stk. pr. linje og højst 20 i alt; hver ret kun én gang | zod og trigger | FR-004, Assumptions |
| Salgsstedet har `enabled = true` og er aktivt | Service | FR-005, FR-025 |
| `pickupAt` står i serverens liste for salgsstedet: åben ugedag, ikke lukket, inden for horisonten, før fristen, i fremtiden → ellers 422 `SLOT_UNAVAILABLE` | `slots.js` | FR-005, FR-006 |
| Retten er aktiv, udleveres på salgsstedet og er ikke udsolgt den dag → ellers 422 `ITEM_UNAVAILABLE` | Service | FR-007 |
| Prisen slås op for den bekræftede gæstetype og låses | `catalog.priceFor` | FR-009, FR-010 |

## Seed (C10)

- 10 takeaway-produkter: *Dagens varme ret* og *Dagens vegetarret* for HUB1, HUB2 og HUB3,
  *Globetrotter*, *Sprout*, *Homebound* og *Dagens kage*. Priser: 4.000 øre for både intern og
  ekstern fra 2026-01-01 (KD-PRIS, FR-009).
- `takeaway_pickup_settings` med `enabled = true` for kantinen i hver HUB (HUB1 Kantinen, HUB2
  Kantinen og HUB3's kantine), kl. 15.00–17.00, 15 minutter, frist 14.00, 5 dage og ugedag 1–5.
  Kayīs og Madboderne har ingen række (spec, Assumptions).
- `takeaway_offerings`: hver kantine udleverer sin HUB's to dagens retter, de tre specialiteter og
  kagen.
- Personalekontoen fra fase 1 bruges. Der kommer ingen nye roller.

## Reporting (Tableau, kun læsning)

| View | Ændring | FR |
|---|---|---|
| `reporting.v_sales` | Frokostgrenen beholder fase 1's filter `purpose = 'lunch'` (K3). Ny gren: én række pr. linje i en betalt takeaway-bestilling med `sales_type = 'Takeaway'`. Historiske PLU'er med `sales_type = 'takeaway'` vises som "Takeaway". Nye kolonner til sidst: `pickup_hub` og `fulfilment_status` | FR-028, FR-030, FR-031 |
| `reporting.v_takeaway_orders` (nyt) | Én række pr. bestilling i alle statusser: `order_id`, `source`, `is_test`, `payment_channel`, `hub`, `sales_point`, `guest_type`, `payment_method`, `amount_ore`, `amount_dkk`, `quantity`, `ordered_at_local`, `pickup_at_local`, `pickup_date`, `collected_at_local`, `status` (dansk) | FR-028, FR-030, GAP G4 |

Manglende værdier vises som "Ukendt". `tableau_reader` får `SELECT` på det nye view og kan stadig
ikke skrive.

## Afvigelser fra 3. normalform (C9, BØR)

| Kolonne | Hvorfor |
|---|---|
| `takeaway_order_lines.unit_price_ore` | Kopi fra bestillingstidspunktet. En senere prisændring må ikke ændre en bestilling (FR-010, FR-025) |
| `takeaway_orders.sales_point_id` (også i `payments`) | Nødvendig for `UNIQUE (sales_point_id, pickup_date, order_number)` og indekset til køkkenet. En trigger holder den lig med betalingen |
| `takeaway_orders.fulfilment_status` sammen med `takeaway_status_changes` | Status er den nuværende tilstand, og hændelserne er historikken. Begge skrives i samme transaktion |
