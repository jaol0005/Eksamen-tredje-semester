# Prompt: Ændringer efter Martines feedback på PoC'en

- **Dato:** 2026-12-11
- **Værktøj:** Claude Code
- **Prompt (niko):** "det her er din ændringer som Martine har givet os efter hun har set nogle af
  vores POC, kan du lave de her ændringer til den her?" med noterne fra mødet:
  - Billetten skal gælde hele dagen; det er fint, at medarbejderne går ned og får frokost to gange
    om dagen med den samme billet.
  - Drop interne og eksterne brugere med separate login eller gæstelogin. En intern bruger
    inviterer typisk den eksterne og tilføjer gæsten, når de selv bestiller frokost; gæsten koster
    60,95 kr.
  - Drop nedtælling.
  - Tilføj ugens menukort, fx via et API, der henter menuen hver søndag.
- **Opfølgning:** "ja, commit og push og ret spec og plan også" og "tilføj tasks til tasks.md og
  tasks2.md også"
- **Formål:** At tilpasse PoC'en, spec og plan til kundens feedback før aflevering.

## Resultat

- **Gæster som tilkøb:** `guestCount` (0–5) på `POST /api/lunch/purchases`; beløbet er
  medarbejderpris + antal × gæstepris (60,95 kr.). `lunch_purchases` har `guest_count` og
  `guest_unit_price_ore`. Betalingsskærmen viser "1 + 2 gæster".
- **Ingen gæstetyper:** gæstetype på brugeren, mailbekræftelse af lejermail, admins bekræftelse og
  siderne til det er fjernet (migration 007). Kun mails på et aktivt lejerdomæne kan oprette en
  profil. Takeaway bruger medarbejderprisen.
- **Billet hele dagen:** var allerede sådan; nu står det på betalingsskærmen, forsiden og ved køb.
- **Nedtælling:** PoC'en havde ingen; kravet om ingen nedtælling står nu i spec FR-013.
- **Ugens menu:** modulet `menu` med `MenuSource`-adapter (`fake` eller `api`), søndagsjob,
  `GET /api/menu/week`, `POST /api/admin/menu/refresh` og skærmen *Ugens menu*.
- **Tableau:** `reporting.v_sales` deler et køb med gæster i medarbejder og gæster;
  `v_daily_sales` tæller personer.
- Spec (`spec.md`, `spec2.md`), plan (`plan.md`, `plan2.md`), kontrakten og README er opdateret.
- Tasks: Phase 10 i `tasks.md` (T074–T091) og `tasks2.md` (T092–T094); det udførte er markeret [X],
  de åbne er dokumentation (T087, T094), skærmbilleder (T088), egne ændringer (T089), menu-API (T090)
  og en udskudt aktiveringsmail (T091).
- Tests: 25 backend-testfiler med 232 tests og 15 frontend-tests bestået; typecheck, ESLint og
  Prettier er rene. API'et er røgtestet i Docker. Skærmene er ikke set i en browser af Claude.

## Kendte begrænsninger

- Mailen verificeres ikke ved oprettelse af profil; en aktiveringsmail kan tilføjes senere.
- Madkastellets menu-API kendes ikke; formatet i `HttpMenuSource` skal tilpasses, når det kendes.

## Egne ændringer

_Udfyldes af gruppen._
