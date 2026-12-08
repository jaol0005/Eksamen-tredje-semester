# Tableau: forbindelse og dashboard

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
| `v_sales` | Ét samlet salgsview: appens betalinger (`source = 'App'`) og historiske kassedata (`source = 'Historisk import'`). Kolonner: `source`, `is_test`, `test_payment`, `sales_type` (lunch/takeaway/other), `hub`, `outlet`, `guest_type`, `payment_method`, `quantity`, `amount_ore`, `amount_dkk`, `period_month`, `sales_date`, `occurred_at_local`, `pickup_hub` | Salg pr. HUB, salgssted, måned og gæstetype; app mod kasse |
| `v_daily_sales` | Solgte frokoster pr. HUB, salgssted og dag fra begge kilder | Udvikling pr. dag og sammenligning med optælling |
| `v_quarter_activity` | Transaktioner pr. kvarter 11.00–13.45 pr. måned (kassedata) | Spidsbelastning i frokosten |
| `v_outlets` | HUB'er og salgssteder med antal salgssteder pr. HUB | Note om HUB1's tre salgssteder |

Tider vises i dansk tid. Appens betalinger er markeret `Testbetaling = Ja`, så de kan filtreres fra.
`quantity` for appens takeaway er antal retter i bestillingen; `pickup_hub` er HUB'en, hvor maden
hentes (for historisk takeaway udledt af varetitlen, ellers tom).

## Dashboard (skal bygges i Tableau Desktop af gruppen)

Projektfilen `tableau/madkastellet.twb` og skærmbilleder i `docs/tableau/` laves i Tableau Desktop
(spec fase 1, T060). Forslag til de fire visninger:

a. **Frokoster pr. HUB og måned** – `v_sales`, filter `sales_type = lunch`, søjler pr. `hub`, farve
   efter `guest_type`.
b. **Frokoster pr. dag** – `v_daily_sales`, linje pr. `hub`, `sales_date` som kontinuert dato.
c. **Spidsbelastning** – `v_quarter_activity`, `quarter_label` på x-aksen, `transactions` på y-aksen,
   en linje pr. `hub`.
d. **Takeaway pr. afhentnings-HUB** – `v_sales`, filter `sales_type = takeaway`, `pickup_hub` og
   `period_month`.

Tilføj en note til HUB1: den har tre salgssteder (Kantinen, Kayīs, Madboderne), så tal for HUB1 er
ikke direkte sammenlignelige med HUB2 og HUB3 (`v_outlets.outlets_in_hub`).

Afstemning efter import af september: 25.458 frokoster (813.675,50 kr.) og 1.128 takeaway-retter
(45.100,00 kr.).

## Pilot: app mod optælling

Ved en pilot kan `v_daily_sales` (kilde App) sammenholdes med en manuel optælling af udleverede
frokoster pr. salgssted og dag. Forskellen viser, hvor mange der stadig betaler ved kassen, og om
betalingsskærmen bruges som forventet. Brug filteret `test_payment = Nej`, når appen kører med
rigtige betalinger.
