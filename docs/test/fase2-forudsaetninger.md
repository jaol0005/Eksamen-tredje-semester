# Fase 2: forudsætninger fra fase 1 (T001)

Tjekket 2026-12-10, før fase 2 blev påbegyndt (tasks2.md T001, plan2.md "Afhængigheder af fase 1").

## Fase 1-tasks

| Krav i tasks2.md | Status |
|---|---|
| T001–T036 (Setup og Foundational) | Færdige |
| T043 `NetsGateway`, T044 `SimulatedWalletGateway` (K2), T045 frokostens handler med `checkoutInfo` | Færdige |
| T049–T052 testmiljø- og betalingskomponenter | Færdige |
| T079–T081 admin for stamdata | Færdige (US4, 2026-12-10) |
| T083–T089 import og `reporting` (K3) | Færdige (US5, 2026-12-10) |

`npm test` i api-containeren: 20 testfiler, 229 tests bestået, 1 sprunget over (afstemningen med
de rigtige kassefiler, som ikke ligger i `data/kassedata/`).

## K1–K7

| Punkt | Hvor | Resultat |
|---|---|---|
| K1 `registerPurposeHandler(purpose, { onConfirmed, checkoutInfo })` | `payments/payment.service.js`, `purpose-handlers.js` | Findes; handleren skal have begge funktioner |
| K2 `Checkout.purchaseId` og `returnUrl` fra `checkoutInfo` | `payment.service.js` (`openCheckout`, `checkoutLinks`), `simulated.routes.js` | Bruger handlerens `recordId` og `returnPath` |
| K4 409 `PAYMENT_PENDING` kun inden for samme formål | `lunch/lunch.service.js` (`assertNoPendingLunch` filtrerer på `purpose = 'lunch'`) | Testet i `lunch-purchase.test.js` |
| K5 `start(tx, …)` uden gatewaykald og `openCheckout(paymentId)` efter commit | `payment.service.js` | Testet i `payment-service.test.js` |
| K6 `check:contract` tillader nye enum-værdier | `scripts/check-contract.js` (`ADDITIVE_LISTS`) | Bestået efter fletningen af takeaway-kontrakten (T002) |
| K3 `purpose = 'lunch'` i appdelen af `reporting.v_sales` og `v_daily_sales` | `migrations/005_reporting.js` | Begge views filtrerer på formålet |
| K7 Webhook, afstemningsjob og simuleret gateway er uafhængige af formålet | `webhook.routes.js`, `reconcile-job.js`, `simulated.routes.js` | Slår betalingen op og kalder `verify`; handleren afgør resten |
