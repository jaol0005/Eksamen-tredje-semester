# Analyse: fase 1 (spec.md, plan.md, tasks.md) – 2026-12-07

> **Historisk analyse af gruppens tidligere implementeringsgrundlag.** Den blev udført før den
> selvstændige version og er ikke en aktuel konsistensgodkendelse eller implementeringsstatus.

Kørt efter `/speckit-analyze`-metoden mod constitution forslag 2.0.0. Kun læsning, bortset fra de
rettelser, der står under "Rettet".

## Dækning

- 32 af 32 FR har mindst én task. FR-017, FR-019 og FR-032 (forbud: ingen scanning, ingen ny
  opgave for køkkenet, gæster uden smartphone bruger kassen) dækkes af tjek i T064.
- 9 af 9 SC har en task; SC-009 (måling ved en senere pilot) forberedes i T060.
- 67 tasks; 34 er markeret [Kerne] og bruges også af fase 2.
- Constitution Check: 12 af 12 principper ✅. Én tilføjelse i Complexity Tracking (Mailpit).

## Fund

| ID | Kategori | Alvor | Sted | Fund | Anbefaling |
|---|---|---|---|---|---|
| A1 | Inkonsistens | MEDIUM | spec US3 scenarie 4 / plan R3 | Spec sagde, at en sendt pris eller gæstetype "ignoreres"; planen afviser med 400 | **Rettet** i spec: "afvises med 400, og prisen følger altid …" |
| A2 | Inkonsistens | LOW | spec Key Entities / data-model | Spec havde statusserne afventer, bekræftet, afvist, annulleret; datamodellen har `pending`/`confirmed`/`failed` + `failure_reason` (som fase 2) | **Rettet** i spec: "ikke gennemført (afvist, annulleret eller udløbet)" |
| A3 | Dobbeltarbejde | HIGH | tasks2 T001–T024, T053 | Den fælles kerne står nu både i tasks.md ([Kerne]) og tasks2.md ([Fælles]) | Erstat tasks2's [Fælles]-tasks med henvisninger til fase 1's task-ID'er (tabel i plan.md, "Fælles kerne og fase 2"). Ikke ændret her |
| A4 | Inkonsistens | MEDIUM | openapi-takeaway.yaml | Fase 2's kontrakt definerer `/admin/products`, `/admin/products/{productId}`, `/admin/prices` og `/payments/webhooks/nets`, som nu står i openapi-core.yaml | Lad fase 2 kun udvide skemaerne (fx `kind = takeaway`, `outletIds`) og fjerne de dobbelte paths. Path-parameteren er ensrettet til `{productId}` |
| A5 | Inkonsistens | LOW | tasks2 T011 | Endpointet hedder `/api/admin/users/{id}/confirm-guest-type` i tasks2 og `/api/admin/users/{id}/guest-type` i fase 1's kontrakt (kan også fjerne intern) | Brug fase 1's endpoint |
| A6 | Inkonsistens | LOW | tasks2 T010 | Henviser til "001 FR-005" for HUB'er og salgssteder; efter omnummereringen er FR-005 betaling | Ret til 001 FR-002 og FR-021 |
| A7 | Inkonsistens | LOW | data-model.md (fase 2) | Fase 2 tilføjer `historical_sales.sales_type`, men fase 1 opretter den allerede (`lunch`/`other`) | Fase 2 tilføjer kun værdien `takeaway` og `pickup_hub_id` |
| A8 | Underspecificeret | LOW | spec FR-014 / plan R4 | "Visuelt udtryk" er nu konkretiseret (farver, symbol, mønster, ur, berøring) i planen | Ingen ændring; nævn i rapporten, at uret er en del af FR-015 |
| A9 | Afhængighed | MEDIUM | research R1, R11 | Nets-felter, wallets og HTTPS-krav til retur-URL/webhook er ikke afprøvet mod testkontoen | T017 og T064 tjekker det; gør det i første uge |
| A10 | Navngivning | LOW | .specify/ | Fase 1's research og datamodel hedder `research-fase1.md` og `data-model-fase1.md`, fordi `research.md` og `data-model.md` allerede bruges af fase 2 | Overvej at omdøbe fase 2's til `research2.md` og `data-model2.md` |

Ingen CRITICAL-fund. Ingen overtrædelser af constitution.
