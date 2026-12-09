# Prompt: Testbetalingsside pr. betalingsmetode

- **Dato:** 2026-12-09
- **Værktøj:** Claude Code
- **Prompt (niko):** "Jeg har lige en ting jeg gerne ville have ændre i testbetaling. Ud fra hver
  betalingsmulighed: Kort -> opsæt det klassiske med at man skriver sine kortoplysninger, stadigvæk
  gerne fortæl at det er en testbetaling. Mobilepay -> Her må du gerne simulere en telefon der har
  åbent appen og hvor man skriver sit telefon nummer ind. Apple pay -> Her må du også gerne simulere
  en telefon som viser udkastet af hvordan det ser ud."
- **Formål:** At gøre den simulerede betaling (`PAYMENT_GATEWAY=fake`) mere realistisk til demoen.

## Resultat

- `backend/src/modules/payments/fake-checkout.routes.js` viser nu en side pr. metode: en
  kortformular, en simuleret telefon med MobilePay og en simuleret telefon med Apple Pay-arket.
- Betalingsmetoden sendes med til gatewayen (`createPayment({ method })`). Nets-adapteren bruger den
  ikke.
- Felterne til kort og telefonnummer har ingen `name`, så de sendes aldrig til serveren (C7, FR-010).
  Det er testet i `backend/tests/integration/fake-checkout.test.js`.
- Apple Pay er stadig mærket som simuleret og udskudt (spec FR-012, clarify).
- Tests: 25 testfiler, 231 tests bestået. Siderne er afprøvet i browseren.

## Egne ændringer

_Udfyldes af gruppen._
