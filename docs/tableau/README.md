# Tableau: datagrundlag og forbindelse (FR-032–FR-034, fase 2 FR-027, FR-030)

Ledelsen bruger Tableau Desktop til visning a–d. Appen har ingen rapporter (FR-028). Tableau læser
kun skemaet `reporting` i PostgreSQL som rollen `tableau_reader`, som ikke kan skrive
(`default_transaction_read_only = on`) og ikke har adgang til appens tabeller i `public`.

## Forbindelse

| Felt | Værdi |
|---|---|
| Server | `localhost` (maskinen, der kører `docker compose up`) |
| Port | `5432` |
| Database | `madkastellet` (værdien af `POSTGRES_DB` i `.env`) |
| Bruger | `tableau_reader` |
| Adgangskode | `TABLEAU_READER_PASSWORD` fra `.env` |

I Tableau Desktop: *Connect → PostgreSQL*, udfyld felterne, og vælg skemaet `reporting`.

**Reserve (CSV)**: Kan Tableau ikke forbinde, skriver
`docker compose exec api npm run export:tableau` hvert view som UTF-8-CSV (med BOM) til
`./exports/`. Filerne kan åbnes i Tableau som *Text file*.

## Views

| View | Indhold | Bruges til |
|---|---|---|
| `v_sales` | Én række pr. bekræftet frokostbetaling fra appen, pr. linje i en betalt takeaway-bestilling og pr. importeret månedstal pr. PLU. Kolonner: `source` (App / Historisk import), `is_test` (Ja / Nej), `payment_channel`, `sales_type` (Frokost / Takeaway / Andet), `hub`, `sales_point`, `guest_type`, `payment_method`, `quantity`, `amount_ore`, `amount_dkk`, `period_month`, `sales_date`, `occurred_at_local`, `pickup_hub`, `fulfilment_status` | Visning a, b og c |
| `v_app_payments` | Alle appbetalinger uanset status med `purpose` (Frokost / Takeaway) og `status` på dansk | FR-029, SC-007 |
| `v_daily_sales` | Frokoster pr. HUB, salgssted, dag og kilde. Takeaway tælles ikke som frokost | FR-034 |
| `v_quarter_activity` | Transaktioner pr. kvarter 11.00–13.45 (12 kvarterer, også dem med 0) pr. salgssted, måned og kilde | Visning d |
| `v_sales_points` | HUB, salgssted og antal aktive salgssteder pr. HUB | Note om HUB1 |
| `v_takeaway_orders` | Én række pr. takeaway-bestilling i alle statusser: HUB, salgssted, gæstetype, metode, kanal, beløb, antal, `ordered_at_local`, `pickup_at_local`, `pickup_date`, `collected_at_local` og `status` (Afventer betaling, Betalt, Klar til afhentning, Udleveret, Ikke afhentet, Ikke gennemført) | FR-028, FR-030, GAP G4 |

Alle tidspunkter med `_local` er dansk tid (Europe/Copenhagen). Manglende værdier vises som
"Ukendt". Beløb står både i øre (heltal) og i kroner.

## Filtre i dashboardet

- `source`: App eller Historisk import. Appens betalinger er testbetalinger (`is_test = Ja`) og
  skal holdes adskilt fra kassedataene.
- `payment_channel`: "Nets testmiljø" eller "Simuleret" for appen, "Ukendt" for kassedata.
- `sales_type`: Frokost, Takeaway eller Andet. Visning a–d bruger Frokost; takeaway har sin egen
  side med `v_takeaway_orders`.

## Noter

- **HUB1** omfatter tre salgssteder: Kantinen, Kayīs og Madboderne (`v_sales_points`). HUB2 og
  HUB3 har hver én kantine. Sammenligninger pr. HUB skal derfor læses med det i mente.
- **Historisk takeaway** bogføres i kassesystemet i HUB2 (kolonnen `hub`), mens `pickup_hub`
  viser afhentnings-HUB'en, når varenavnet har den (fx "Dagens varme ret HUB1"). Retter uden HUB i
  navnet (Globetrotter, Sprout, Homebound, Dagens kage) har `pickup_hub = Ukendt`.
- **Udleveret og Ikke afhentet** kan skelnes i `v_takeaway_orders.status` og
  `v_sales.fulfilment_status`. En udlevering, som personalet har fortrudt, tæller ikke.
- **Pilot**: `v_daily_sales` kan sammenholdes med en manuel optælling af udleverede frokoster pr.
  dag og salgssted. Afvigelser viser, hvor mange der spiser uden at have betalt i appen (FR-034).

## Mangler (fase 1 T092)

Projektfilen `tableau/madkastellet.twb` og skærmbillederne af visning a–d laves i Tableau Desktop,
når de rigtige kassefiler er importeret (T091). Views og forbindelse ovenfor er klar og testet
(`backend/tests/integration/reporting.test.js` og `takeaway-reporting.test.js`).
