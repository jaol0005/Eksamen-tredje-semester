# Fase 1: lokal belastningstest

Kørt 10. december 2026 med FakePaymentGateway mod et isoleret API og databasen
`madkastellet_load_20261210`. Eksisterende brugere og betalingshistorik blev ikke brugt.

- Scenarie: `load/k6/lunch.js`, 30 iterationer pr. minut i fem minutter.
- 151 iterationer og 459 HTTP-kald; HTTP-fejl: 0 %.
- Statusopslag: p95 6 ms i dette lokale miljø.
- Databasekontrol: 151 testbetalinger bekræftet, 0 afventende, 0 fejlede.

Resultatet måler Fake-gatewayen og den lokale konfiguration. Det dokumenterer ikke
Nets' svartid, browseroplevelsen eller en faktisk Nexi-testbetaling. Testdatabasen
er bevaret; det særskilte test-API er stoppet.
