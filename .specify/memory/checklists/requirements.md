# Specification Quality Checklist: Fase 1 – Frokostbetaling med digital betalingsbekræftelse

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-12-08
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Projektspecifikke tjek (constitution 2.0.0)

- [x] Hver user story og hvert FR (FR-001–FR-034) har en kildehenvisning (PF, INT, BPMN, GAP, KD eller C1–C12) (C1)
- [x] Tal fra interviewet er markeret som Madkastellets estimater (C5)
- [x] Højeste antal trin fra åbning af appen til betalingsbekræftelsen er angivet: 3 trin (FR-010, C4)
- [x] p95 under 2 sekunder ved mindst 22 transaktioner pr. minut (FR-024, C4)
- [x] Afsnit om, hvad fase 1 løser og ikke løser
- [x] Uden for omfanget: QR-scanning, registrering af udlevering, fase 2, fase 3 og live-integration med kassesystemet
- [x] De syv påkrævede edge cases er med: gentagne bekræftelser, Nets eller databasen svarer ikke, skærmbilleder, frokost der ikke hentes, vintertid 25/10-2026, gæst uden smartphone og prisændring midt i frokosten
- [x] Højst 3 [NEEDS CLARIFICATION]-markører (0 brugt)
- [x] Dansk tekst, engelske navne til kode, API og database (Key Entities)

## Notes

- Nets, Tableau, UTC, 401/403 og "view eller CSV-eksport" nævnes i spec'en. De er rammer og krav
  fastlagt i constitution (C2, C5–C7 og "Teknologiske rammer") og ikke designvalg i spec'en. Derfor
  er de godkendt under "No implementation details". Belastningsværktøjet (k6) er overladt til planen.
- De engelske navne under Key Entities er med, fordi brugeren bad om det og constitution kræver
  det. Den endelige datamodel fastlægges i planen.
- Kildefilerne var ikke vedhæftet ved genskrivningen 2026-12-08. Tal og citater fra dem er
  overtaget fra den tidligere spec (commit `5d39169`) og fra constitution og bør tjekkes mod
  kildefilerne ved review.
- Bør afklares i `/speckit-clarify`, selv om der er en antagelse: dagens visuelle udtryk,
  verificering af lejer-mail, betalingsmetoder i Nets testmiljø og formatet på kassesystemets
  eksportfiler.
- FR-numrene er ændret i forhold til den tidligere spec. `plan.md`, `tasks.md`,
  `data-model-fase1.md` og `contracts/openapi-core.yaml` henviser til de gamle numre og skal laves
  igen med `/speckit-plan` og `/speckit-tasks`.
