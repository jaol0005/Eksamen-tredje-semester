# Prompt: Spec for fase 2 (takeaway)

- **Dato:** 2026-12-07
- **Værktøj:** Claude Code (Claude Opus 5.5) med Spec Kit 1.0.13, svarende til `/speckit-specify`
- **Formål:** At skrive spec for fase 2 (bestilling og betaling af takeaway, valg af
  afhentningstidspunkt og køkkenets oversigt over betalte bestillinger) ud fra constitution
  versionsforslag 2.0.0.

## Prompt

> derefter lav fase 2 ud fra den her constitution i specify

Kilder givet til AI'en: constitution versionsforslag 2.0.0, spec for fase 1, interviewnoter
26/11, gap-analysen (G1–G6), kassedata sep–okt 2026 og Prisoversigt.xlsx.

## Resultat

`.specify/memory/spec2.md` med 5 user stories (P1–P3), 32 funktionelle krav med
kildehenvisning, key entities, 8 succeskriterier, kanttilfælde, antagelser og afgrænsning. AI'en
lavede også en kvalitetstjekliste (Spec Kit `checklists/requirements.md`), som ikke er lagt i
repoet.

AI'en fandt i kassedataene, at takeaway i dag er aftensmad til 40 kr. pr. ret, betales forud
online via QuickPay (ca. 2,2 stk. pr. bestilling) og bogføres i HUB2 Kantinen under *Møde og
Konference Mad* for alle tre HUB'er. Det er brugt som kilde (KD-TA).

Åbne spørgsmål, som AI'en har besvaret med antagelser:

- Afhentningstidsrum og bestillingsfrist (antaget: 15-minutters intervaller, frist kl. 14.00,
  5 åbningsdage frem).
- Om interne gæster skal have en anden takeaway-pris (antaget: nej, 40 kr. for alle).
- Hvilket salgssted i HUB1 der udleverer takeaway (antaget: stamdata).

## Egne ændringer

- _(udfyldes af gruppen)_
