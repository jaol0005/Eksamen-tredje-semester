# Tableau: forbindelse og dashboard

> **Planlagt design/reference – ikke en aktiv forbindelse.** Tableau-opsætningen, views,
> credentials og testpåstande nedenfor stammer fra gruppens tidligere implementering. Denne
> branch har endnu ingen database, reporting-schema, Tableau-bruger eller verificeret Tableau-
> integration. Brug oplysningerne som krav/reference, og verificér dem igen efter implementering.

Tableau læser direkte fra PostgreSQL med den read-only bruger `tableau_reader`, som kun har
`SELECT` på skemaet `reporting` og ingen adgang til `public` (persondata, betalingsdetaljer).
Det er testet automatisk i `backend/tests/integration/reporting-view.test.js`.

## Forbindelse (Tableau Desktop)

*Opret forbindelse → Til en server → PostgreSQL*

| Felt | Værdi |
|---|---|
| Server | `localhost` (eller IP'en på maskinen, der kører Docker) |
| Port | `5432` (eller `DB_PORT` fra `.env`) |
| Database | `madkastellet` |
| Godkendelse | Brugernavn og adgangskode |
| Brugernavn | `tableau_reader` |
| Adgangskode | værdien af `TABLEAU_READER_PASSWORD` i `.env` |
| SSL | Fra (lokalt) |

Vælg skemaet `reporting`.

## Views

| View | Indhold | Bruges til |
|---|---|---|
| `v_sales` | Ét samlet salgsview: appens betalinger (`source = 'App'`) og historiske kassedata (`source = 'Historisk import'`). Kolonner: `source`, `is_test`, `test_payment`, `sales_type` (lunch/takeaway/other), `hub`, `outlet`, `guest_type`, `payment_method`, `quantity`, `amount_ore`, `amount_dkk`, `period_month`, `sales_date`, `occurred_at_local`, `pickup_hub`, `ordered_at_local`, `pickup_at_local`, `status`, `status_label` | Salg pr. HUB, salgssted, måned og gæstetype; app mod kasse |
| `v_takeaway_lines` | Én række pr. ret i appens betalte takeaway-bestillinger: `order_number`, `hub`, `outlet`, `guest_type`, `payment_method`, `product`, `quantity`, `unit_price_ore`, `line_total_ore`, `status`, `status_label`, `ordered_at_local`, `pickup_at_local`, `pickup_date` | Retter pr. HUB og dag; ikke afhentede bestillinger |
| `v_daily_sales` | Solgte frokoster pr. HUB, salgssted og dag fra begge kilder | Udvikling pr. dag og sammenligning med optælling |
| `v_quarter_activity` | Transaktioner pr. kvarter 11.00–13.45 pr. måned (kassedata) | Spidsbelastning i frokosten |
| `v_outlets` | HUB'er og salgssteder med antal salgssteder pr. HUB | Note om HUB1's tre salgssteder |

Tider vises i dansk tid. Appens betalinger er markeret `Testbetaling = Ja`, så de kan filtreres fra.
`quantity` for appens takeaway er antal retter i bestillingen; `pickup_hub` er HUB'en, hvor maden
hentes (for historisk takeaway udledt af varetitlen, ellers tom). `status_label` er "Betalt" for
appens frokost, "Betalt", "Klar til afhentning", "Udleveret" eller "Ikke afhentet" for appens
takeaway og "Ukendt" for historiske data, så ikke afhentede bestillinger kan tælles for sig.

## Dashboard (skal bygges i Tableau Desktop af gruppen)

Projektfilen `tableau/madkastellet.twb` og skærmbilleder i `docs/tableau/` laves i Tableau Desktop
(spec fase 1, T060). De fire visninger fra spec FR-027 (filter `source = Historisk import`,
`sales_type = lunch`):

a. **Frokostomsætning inkl. moms pr. HUB, september 2026** – `v_sales`, `period_month` = september,
   sum af `amount_dkk` pr. `hub`.
b. **Antal frokoster pr. HUB, september 2026** – `v_sales`, sum af `quantity` pr. `hub`.
c. **Antal frokoster pr. måned og HUB, september og oktober 2026** – `v_sales`, `period_month` og
   `hub`, sum af `quantity`.
d. **Kasseaktivitet pr. kvarter og HUB, september 2026, 11.00–13.59** – `v_quarter_activity`,
   `quarter_label` på x-aksen, `transactions` på y-aksen, en linje eller søjle pr. `hub`
   (12 kvarterer pr. HUB).

Takeaway (fase 2) kan vises i et ekstra ark: `v_sales` med `sales_type = takeaway` pr.
`pickup_hub`, og `v_takeaway_lines` pr. `product` og `status_label`.

Tilføj en note til HUB1: den har tre salgssteder (Kantinen, Kayīs, Madboderne), så tal for HUB1 er
ikke direkte sammenlignelige med HUB2 og HUB3 (`v_outlets.outlets_in_hub`).

Afstemning efter import af september: 25.458 frokoster (813.675,50 kr.) og 1.128 takeaway-retter
(45.100,00 kr.).

## Pilot: app mod optælling

Ved en pilot kan `v_daily_sales` (kilde App) sammenholdes med en manuel optælling af udleverede
frokoster pr. salgssted og dag. Forskellen viser, hvor mange der stadig betaler ved kassen, og om
betalingsskærmen bruges som forventet. Brug filteret `test_payment = Nej`, når appen kører med
rigtige betalinger.
