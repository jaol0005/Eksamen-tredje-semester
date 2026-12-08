// Kun når PAYMENT_GATEWAY=fake: en simpel testbetalingsside, så hele flowet kan vises uden
// internet eller Nets-nøgler. Siden er tydeligt mærket som test og bruger ingen kortdata.
import { Router } from 'express';
import { errors } from '../../middleware/errors.js';

const page = (id, p) => `<!doctype html><html lang="da"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Testbetaling</title>
<style>body{font-family:system-ui,sans-serif;max-width:420px;margin:40px auto;padding:0 16px;color:#1b1b1b}
.box{border:2px dashed #b45309;border-radius:12px;padding:16px;background:#fffbeb}
button{display:block;width:100%;margin:10px 0;padding:14px;font-size:17px;border-radius:10px;border:0;cursor:pointer}
.ok{background:#166534;color:#fff}.no{background:#b91c1c;color:#fff}.cancel{background:#e5e7eb}</style></head>
<body><div class="box"><h1>Testbetaling</h1><p>Simuleret betalingsside (PAYMENT_GATEWAY=fake). Ingen rigtige penge og ingen kortdata.</p>
<p><strong>Beløb:</strong> ${(p.amountOre / 100).toFixed(2).replace('.', ',')} kr.</p></div>
<form method="post" action="${id}/approve"><button class="ok">Godkend betaling</button></form>
<form method="post" action="${id}/decline"><button class="no">Afvis (som et afvist kort)</button></form>
<form method="post" action="${id}/cancel"><button class="cancel">Annullér</button></form></body></html>`;

export function fakeCheckoutRoutes({ gateway }) {
  const r = Router();
  r.get('/fake-gateway/checkout/:id', (req, res) => {
    const p = gateway.payments.get(req.params.id);
    if (!p) throw errors.notFound('Testbetalingen findes ikke.');
    res.type('html').send(page(req.params.id, p));
  });
  for (const [action, outcome] of [
    ['approve', 'approved'],
    ['decline', 'declined'],
    ['cancel', 'cancelled'],
  ]) {
    r.post(`/fake-gateway/checkout/:id/${action}`, (req, res) => {
      const p = gateway.payments.get(req.params.id);
      if (!p) throw errors.notFound('Testbetalingen findes ikke.');
      gateway.setOutcome(req.params.id, outcome);
      res.redirect(303, outcome === 'cancelled' ? p.cancelUrl : p.returnUrl);
    });
  }
  return r;
}
