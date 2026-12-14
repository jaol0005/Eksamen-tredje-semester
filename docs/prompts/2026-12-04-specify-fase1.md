# Prompt: Spec for fase 1 (betaling og betalingskontrol)

- **Dato:** 2026-12-04
- **Værktøj:** Claude Code med Spec Kit 1.0.13, svarende til `/speckit-specify`
  efterfulgt af `/speckit-clarify`
- **Formål:** At skrive spec for fase 1 (betaling med kort, Apple Pay eller MobilePay, QR-kode og
  scanning ved buffetens indgang) ud fra constitution v1.0.0.

## Prompt

> vi skal nemlig have lave specify delen fase 1, kan du hjælpe med det ud fra vores constitution

Kilder givet til AI'en: constitution v1.0.0, interviewnoter 26/11, BPMN as-is (betaling),
gap-analysen (G1–G6), kassedata sep–okt 2026 og Prisoversigt.xlsx.

## Resultat

`.specify/memory/spec.md` med 6 user stories (P1–P3), 36 funktionelle krav med
kildehenvisning, key entities, 8 succeskriterier, kanttilfælde, antagelser og afgrænsning, samt
`.specify/memory/checklists/requirements.md`.

AI'en stillede tre afklarende spørgsmål med forslag, som gruppen godkendte:

- En betalt, ikke hentet frokost gælder resten af dagens servering og bortfalder uden refusion.
- En frokost kan scannes på alle salgssteder i samme HUB, men ikke i en anden HUB.
- En gæst uden smartphone betaler ved kassen som i dag.

## Senere ændringer

- 2026-12-07: Spec'en er tilpasset constitution versionsforslag 2.0.0 (commit 63e932b).
  QR-scanning er fjernet og erstattet af en digital betalingsskærm, gatewayen er Nets
  testmiljø, og FR-numrene er ændret. Den oprindelige QR-version er beskrevet ovenfor.

## Egne ændringer

- _(udfyldes af gruppen)_
