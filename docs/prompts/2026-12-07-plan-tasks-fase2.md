# Prompt: Plan og tasks for fase 2 (takeaway)

- **Dato:** 2026-12-07
- **Værktøj:** Claude Code (Claude Opus 5.5) med Spec Kit 1.0.13, svarende til `/speckit-plan`
  og `/speckit-tasks`
- **Formål:** At lave den tekniske plan (med Constitution Check mod versionsforslag 2.0.0),
  research, datamodel, API-kontrakt, quickstart og opgaveliste for fase 2.

## Prompt

> okay super, lad os gå videre til plan og tasks i spec kit

## Resultat

`.specify/memory/plan2.md`, `.specify/memory/tasks2.md` (oprindelig 64 tasks i 8 faser),
`.specify/memory/contracts/openapi-takeaway.yaml`, `.specify/research.md`,
`.specify/data-model.md` og `.specify/quickstart2.md`.

Vigtige valg, AI'en har foreslået:

- Nets Easy/Nexi Checkout Payment API v1 med hostet betalingsside; status hentes altid med
  `GET /v1/payments/{id}` før en bestilling bliver betalt (princip 2).
- Kort testes ægte i Nets testmiljø; MobilePay testes, hvis testkontoen tillader det, ellers
  simuleres det; Apple Pay simuleres (kræver verificeret domæne).
- Køkkenets oversigt opdateres ved polling hvert 10. sekund i stedet for WebSocket.
- Ordrenummer "T-042" pr. salgssted og dag; et job hvert 5. minut sætter ikke hentede
  bestillinger til "Ikke afhentet".
- Foundational-fasen bygger den fælles kerne (login, stamdata, betalingsadapter), hvis fase 1
  ikke allerede har gjort det.

## Analyse og rettelser (2026-12-07)

Prompts:

> okay super næste trin er vel /speckit.analyze, som jeg lige tænker vi laver bare for at tjekke spec, plan og opgaverne hænger sammen

> Ja du må gerne rette fundene i plan2 og tasks2

> gerne ret det som ikke er rettet endnu

`/speckit-analyze` fandt 15 fund (1 CRITICAL, 3 HIGH, 5 MEDIUM, 6 LOW) og en dækning på
39 af 40 krav. Rettelser:

- Princip 8: `catalog` delt i `locations` (HUB'er og salgssteder) og `catalog` (produkter og
  priser).
- 5 nye Foundational-tasks (lokationer, profil og gæstetype med test, import og
  Tableau-view); fælles tasks markeret [Fælles]; tasks nummereret om til T001–T069.
- Princip 10: timeouts og test for en database, der ikke svarer; fejl logges med reference til
  betaling og bestilling.
- Sen bekræftelse fra Nets efter annullering frigiver eller refunderer beløbet.
- `GET /api/takeaway/outlets` i kontrakten; SC-003 dækket; FR-numre tilføjet i tasks.
- spec2: grænse på 20 stk. pr. bestilling som antagelse, kagen koster 40 kr. som de øvrige
  retter, og statussen "Ikke gennemført" for afviste og annullerede betalinger.
- Promptlogs for fase 1 og fase 2 lagt i `docs/prompts/`.

## Egne ændringer

- _(udfyldes af gruppen)_
