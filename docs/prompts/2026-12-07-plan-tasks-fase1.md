# Prompt: plan og tasks for fase 1 efter constitution 2.0.0

**Dato**: 2026-12-07
**Værktøj**: Claude (Spec Kit-metoden: `/speckit-plan`, `/speckit-tasks`, `/speckit-analyze`)

## Formål

Lave plan, research, datamodel, kontrakt, quickstart og tasks for fase 1 (frokostbetaling) efter
constitution forslag 2.0.0, så fase 1 ejer den fælles kerne, og den kun bygges ét sted.

## Prompt (kort)

> Lav spec, plan og tasks for fase 1 (frokostbetaling) igen efter constitution forslag 2.0.0:
> QR-scanning og kokke-godkendelse er ude; i stedet Nets testmiljø, backend-verificeret betaling
> og en digital betalingsskærm med dato, salgssted og dagens visuelle udtryk; browser-PWA-demo på
> iPhone. Fase 1's plan og tasks skal eje den fælles kerne fra tasks2 ([Fælles]). Rør ikke
> fase 2-filerne. Dansk; navne i kode på engelsk.

## Resultat

- `spec.md` var allerede tilpasset 2.0.0 (commit 63e932b). To små rettelser efter analysen
  (US3 scenarie 4 og statusserne under Key Entities).
- Nye filer: `.specify/memory/plan.md`, `.specify/memory/tasks.md` (67 tasks, 34 [Kerne]),
  `.specify/memory/contracts/openapi-core.yaml`, `.specify/research-fase1.md`,
  `.specify/data-model-fase1.md`, `.specify/quickstart.md`, `.specify/analyze-fase1-2026-12-07.md`.
- Vigtige valg: dagens visuelle udtryk beregnes af serveren med HMAC af datoen; nyt forsøg
  genbruger en afventende betaling; kassedata gemmes aggregeret (måned, dag, kvarter); Mailpit til
  verificering af lejermail.

## Egne ændringer

_Udfyldes af gruppen: hvad har I rettet, fravalgt eller tilføjet?_
