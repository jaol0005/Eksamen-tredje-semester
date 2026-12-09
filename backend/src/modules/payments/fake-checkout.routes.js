// Kun når PAYMENT_GATEWAY=fake: simulerede betalingssider, så hele flowet kan vises uden internet
// eller Nets-nøgler. Der er én side pr. betalingsmetode:
// - kort: en klassisk kortformular
// - MobilePay: en simuleret telefon med appen, hvor gæsten taster sit telefonnummer
// - Apple Pay: en simuleret telefon med betalingsarket (rigtig Apple Pay er udskudt, spec FR-012)
// Alle sider er tydeligt mærket som testbetaling. Felterne til kort og telefonnummer har ingen
// name-attribut og sendes derfor aldrig til vores server (C7, FR-010): kun knapperne Godkend,
// Afvis og Annullér sendes som en tom POST.
import { Router } from 'express';
import { errors } from '../../middleware/errors.js';

const kr = (ore) => `${(ore / 100).toFixed(2).replace('.', ',')} kr.`;
const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const BASE_CSS = `
*{box-sizing:border-box}
body{font-family:-apple-system,system-ui,"Segoe UI",sans-serif;margin:0;padding:24px 16px 40px;color:#1b1b1b;background:#f3f4f6}
.wrap{max-width:440px;margin:0 auto}
.test{border:2px dashed #b45309;border-radius:12px;padding:10px 14px;background:#fffbeb;color:#78350f;font-size:14px;margin-bottom:16px}
.test strong{display:block;font-size:16px;color:#92400e}
.tools{margin-top:18px;border-top:1px solid #d1d5db;padding-top:12px;font-size:14px;color:#4b5563}
.tools p{margin:0 0 8px}
.tools form{display:inline}
.tools button{background:none;border:1px solid #9ca3af;border-radius:8px;padding:8px 12px;margin:0 6px 6px 0;font-size:14px;cursor:pointer;color:#1f2937}
.tools .no{border-color:#b91c1c;color:#b91c1c}
.err{color:#b91c1c;font-size:14px;min-height:18px;margin:4px 0 0}
`;

const shell = (title, css, body, script = '') => `<!doctype html><html lang="da"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${title}</title><style>${BASE_CSS}${css}</style></head>
<body><div class="wrap">${body}</div>${script ? `<script>${script}</script>` : ''}</body></html>`;

const testBanner = (extra) =>
  `<div class="test" role="note"><strong>Testbetaling</strong>Simuleret betalingsside (PAYMENT_GATEWAY=fake). Der trækkes ingen rigtige penge.${extra ? ` ${extra}` : ''}</div>`;

/** Godkend sendes af sidens egen knap; Afvis og Annullér ligger som testværktøjer under siden. */
const approveForm = (id) => `<form id="approve" method="post" action="${id}/approve"></form>`;
const testTools = (id, declineLabel) => `<div class="tools"><p>Testværktøjer – vælg udfaldet uden at betale:</p>
<form method="post" action="${id}/decline"><button class="no">${declineLabel}</button></form>
<form method="post" action="${id}/cancel"><button>Annullér betalingen</button></form></div>`;

// ---------- Kort ----------

const CARD_CSS = `
.card{background:#fff;border-radius:14px;padding:20px;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.merchant{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #e5e7eb;padding-bottom:12px;margin-bottom:14px}
.merchant b{font-size:17px}.merchant span{font-size:22px;font-weight:700}
label{display:block;font-size:14px;font-weight:600;margin:12px 0 4px}
input{width:100%;font-size:17px;padding:12px;border:1px solid #9ca3af;border-radius:8px;font-family:inherit}
input:focus{outline:3px solid #93c5fd;border-color:#2563eb}
.row{display:flex;gap:12px}.row>div{flex:1}
.pay{display:block;width:100%;margin-top:18px;padding:15px;font-size:18px;font-weight:700;border:0;border-radius:10px;background:#166534;color:#fff;cursor:pointer}
.hint{font-size:13px;color:#4b5563;margin:12px 0 0}
.fill{background:none;border:0;color:#1d4ed8;text-decoration:underline;font-size:14px;padding:0;cursor:pointer}
`;

const cardPage = (id, p) =>
  shell(
    'Testbetaling – kort',
    CARD_CSS,
    `${testBanner('Skriv ikke et rigtigt kort – brug testkortet nedenfor.')}
<div class="card">
  <div class="merchant"><b>Madkastellet</b><span>${kr(p.amountOre)}</span></div>
  <div style="font-size:14px;color:#4b5563">${escapeHtml(p.description)}</div>
  <label for="cc">Kortnummer</label>
  <input id="cc" inputmode="numeric" autocomplete="off" placeholder="1234 5678 9012 3456" maxlength="23">
  <div class="row">
    <div><label for="exp">Udløb (MM/ÅÅ)</label><input id="exp" inputmode="numeric" autocomplete="off" placeholder="MM/ÅÅ" maxlength="5"></div>
    <div><label for="cvc">CVC</label><input id="cvc" inputmode="numeric" autocomplete="off" placeholder="123" maxlength="4"></div>
  </div>
  <label for="holder">Kortholders navn</label>
  <input id="holder" autocomplete="off" placeholder="Navn som på kortet">
  <p class="err" id="err" aria-live="polite"></p>
  <button class="pay" id="pay" type="button">Betal ${kr(p.amountOre)}</button>
  <p class="hint">Testkort: 4111 1111 1111 1111, en fremtidig udløbsdato og en vilkårlig CVC.
    <button class="fill" id="fill" type="button">Udfyld testkort</button></p>
  <p class="hint">Felterne sendes ikke til Madkastellet. Hos Nets indtastes kortet i Nets' egen formular.</p>
</div>
${approveForm(id)}${testTools(id, 'Afvis (som et afvist kort)')}`,
    `
const $=(i)=>document.getElementById(i);
$('cc').addEventListener('input',e=>{e.target.value=e.target.value.replace(/\\D/g,'').slice(0,19).replace(/(.{4})(?=.)/g,'$1 ')});
$('exp').addEventListener('input',e=>{let v=e.target.value.replace(/\\D/g,'').slice(0,4);e.target.value=v.length>2?v.slice(0,2)+'/'+v.slice(2):v});
$('cvc').addEventListener('input',e=>{e.target.value=e.target.value.replace(/\\D/g,'').slice(0,4)});
$('fill').onclick=()=>{const d=new Date();$('cc').value='4111 1111 1111 1111';$('exp').value='12/'+String((d.getFullYear()+2)%100).padStart(2,'0');$('cvc').value='123';$('holder').value='Test Testesen'};
$('pay').onclick=()=>{
  const cc=$('cc').value.replace(/\\s/g,''),exp=$('exp').value,cvc=$('cvc').value,err=$('err');
  const m=/^(\\d{2})\\/(\\d{2})$/.exec(exp);
  if(!/^\\d{13,19}$/.test(cc)){err.textContent='Kortnummeret er ikke gyldigt. Tjek tallene, eller tryk "Udfyld testkort".';return}
  if(!m||+m[1]<1||+m[1]>12||new Date(2000+ +m[2],+m[1])<new Date()){err.textContent='Udløbsdatoen er ikke gyldig. Skriv måned og år, fx 12/28.';return}
  if(!/^\\d{3,4}$/.test(cvc)){err.textContent='CVC skal være 3 cifre. Den står på bagsiden af kortet.';return}
  err.textContent='';$('pay').disabled=true;$('pay').textContent='Betaler…';$('approve').submit();
};`,
  );

// ---------- Fælles telefonramme ----------

const PHONE_CSS = `
.phone{position:relative;width:320px;height:660px;margin:0 auto;border-radius:46px;background:#111;padding:12px;box-shadow:0 10px 30px rgba(0,0,0,.25)}
.screen{position:relative;width:100%;height:100%;border-radius:36px;overflow:hidden}
.notch{position:absolute;top:10px;left:50%;transform:translateX(-50%);width:96px;height:28px;border-radius:16px;background:#000;z-index:3}
.status{display:flex;justify-content:space-between;padding:14px 26px 0;font-size:14px;font-weight:600;height:44px}
.sim{position:absolute;left:0;right:0;bottom:10px;text-align:center;font-size:11px;letter-spacing:.04em;text-transform:uppercase;opacity:.7}
.side{position:absolute;right:-5px;top:150px;width:5px;height:70px;border-radius:0 4px 4px 0;background:#333}
.hidden{display:none!important}
`;

const statusBar = () =>
  `<div class="status"><span id="clock">12:00</span><span aria-hidden="true">●●● ▮</span></div><div class="notch" aria-hidden="true"></div>`;
const CLOCK_JS = `const c=document.getElementById('clock');const t=()=>{c.textContent=new Date().toLocaleTimeString('da-DK',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Copenhagen'})};t();setInterval(t,10000);`;

// ---------- MobilePay ----------

const MOBILEPAY_CSS = `${PHONE_CSS}
.mobilepay .screen{background:#5a78ff;color:#fff}
.mp-head{text-align:center;font-size:24px;font-weight:800;letter-spacing:-.02em;margin:18px 0 4px}
.mp-body{padding:0 22px}
.mp-panel{background:#fff;color:#1b1b1b;border-radius:18px;padding:18px;margin-top:18px}
.mp-panel h2{font-size:17px;margin:0 0 4px}.mp-panel p{margin:0 0 12px;font-size:14px;color:#4b5563}
.mp-amount{font-size:34px;font-weight:800;text-align:center;margin:14px 0 2px}
.mp-to{text-align:center;font-size:15px;opacity:.9}
.mp-input{display:flex;align-items:center;border:2px solid #5a78ff;border-radius:12px;overflow:hidden}
.mp-input span{padding:12px;background:#eef1ff;font-weight:700;color:#3b4fc4}
.mp-input input{flex:1;border:0;font-size:20px;padding:12px;letter-spacing:.06em;width:100%;font-family:inherit}
.mp-input input:focus{outline:none}
.mp-btn{display:block;width:100%;margin-top:14px;padding:14px;border:0;border-radius:28px;font-size:17px;font-weight:700;background:#5a78ff;color:#fff;cursor:pointer}
.mp-btn.light{background:#fff;color:#3b4fc4}
.mp-wait{text-align:center;margin-top:28px}
.mp-dot{width:12px;height:12px;border-radius:50%;background:#fff;display:inline-block;margin:0 4px;animation:b 1s infinite}
.mp-dot:nth-child(2){animation-delay:.2s}.mp-dot:nth-child(3){animation-delay:.4s}
@keyframes b{0%,100%{opacity:.3}50%{opacity:1}}
.mp-done{font-size:60px;text-align:center;margin-top:40px}
.mobilepay .err{color:#b91c1c}
`;

const mobilePayPage = (id, p) =>
  shell(
    'Testbetaling – MobilePay (simuleret)',
    MOBILEPAY_CSS,
    `${testBanner('MobilePay er simuleret: telefonnummeret sendes ingen steder hen.')}
<div class="phone mobilepay"><div class="side" aria-hidden="true"></div><div class="screen">
  ${statusBar()}
  <div class="mp-head">MobilePay</div>
  <div class="mp-amount">${kr(p.amountOre)}</div>
  <div class="mp-to">til Madkastellet</div>
  <div class="mp-body">
    <div class="mp-panel" id="step-phone">
      <h2>Betal med MobilePay</h2>
      <p>Skriv det telefonnummer, du bruger til MobilePay.</p>
      <label for="phone" style="font-size:13px;font-weight:600">Telefonnummer</label>
      <div class="mp-input"><span>+45</span><input id="phone" inputmode="tel" autocomplete="off" placeholder="12 34 56 78" maxlength="11"></div>
      <p class="err" id="err" aria-live="polite"></p>
      <button class="mp-btn" id="next" type="button">Fortsæt</button>
    </div>
    <div class="mp-wait hidden" id="step-wait">
      <p style="font-size:15px">Åbner MobilePay på <b id="shown"></b>…</p>
      <div><span class="mp-dot"></span><span class="mp-dot"></span><span class="mp-dot"></span></div>
    </div>
    <div class="mp-panel hidden" id="step-approve">
      <h2>Godkend betaling</h2>
      <p>Madkastellet beder om ${kr(p.amountOre)}<br>${escapeHtml(p.description)}</p>
      <button class="mp-btn" id="approve-btn" type="button">Godkend ${kr(p.amountOre)}</button>
      <button class="mp-btn light" id="reject-btn" type="button" style="border:2px solid #5a78ff">Afvis</button>
    </div>
    <div class="hidden" id="step-done"><div class="mp-done">✓</div><p style="text-align:center;font-size:17px;font-weight:700">Betalt</p></div>
  </div>
  <div class="sim">Simuleret MobilePay · testbetaling</div>
</div></div>
${approveForm(id)}<form id="decline" method="post" action="${id}/decline"></form>
${testTools(id, 'Afvis betalingen')}`,
    `${CLOCK_JS}
const $=(i)=>document.getElementById(i);const show=(s)=>['phone','wait','approve','done'].forEach(x=>$('step-'+x).classList.toggle('hidden',x!==s));
$('phone').addEventListener('input',e=>{e.target.value=e.target.value.replace(/\\D/g,'').slice(0,8).replace(/(\\d{2})(?=\\d)/g,'$1 ')});
$('next').onclick=()=>{const n=$('phone').value.replace(/\\s/g,'');
  if(!/^\\d{8}$/.test(n)){$('err').textContent='Telefonnummeret skal have 8 cifre. Prøv igen.';return}
  $('err').textContent='';$('shown').textContent='+45 '+$('phone').value;show('wait');setTimeout(()=>show('approve'),1400)};
$('approve-btn').onclick=()=>{show('done');setTimeout(()=>$('approve').submit(),700)};
$('reject-btn').onclick=()=>$('decline').submit();`,
  );

// ---------- Apple Pay ----------

const APPLEPAY_CSS = `${PHONE_CSS}
.applepay .screen{background:linear-gradient(#cfd8e3,#8fa3b8);color:#111}
.ap-bg{padding:40px 22px;color:#1f2937}
.ap-bg h2{margin:0 0 6px;font-size:22px}.ap-bg p{margin:0;font-size:14px}
.ap-sheet{position:absolute;left:0;right:0;bottom:0;background:#f2f2f7;border-radius:22px 22px 0 0;padding:16px 18px 40px;box-shadow:0 -4px 20px rgba(0,0,0,.2);animation:up .35s ease-out}
@keyframes up{from{transform:translateY(100%)}to{transform:none}}
.ap-top{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
.ap-logo{font-size:22px;font-weight:600;letter-spacing:-.02em}
.ap-cancel{background:#e5e5ea;border:0;border-radius:14px;padding:6px 12px;font-size:14px;color:#007aff;cursor:pointer}
.ap-rows{background:#fff;border-radius:12px}
.ap-row{display:flex;justify-content:space-between;padding:12px 14px;border-bottom:1px solid #e5e5ea;font-size:14px}
.ap-row:last-child{border-bottom:0}
.ap-row span:first-child{color:#8e8e93;text-transform:uppercase;font-size:12px;padding-top:2px}
.ap-card{display:flex;align-items:center;gap:10px}
.ap-chip{width:38px;height:24px;border-radius:4px;background:linear-gradient(135deg,#1e3a8a,#3b82f6)}
.ap-total{display:flex;justify-content:space-between;align-items:baseline;padding:14px 4px 6px}
.ap-total span:first-child{font-size:13px;color:#8e8e93;text-transform:uppercase}
.ap-total b{font-size:26px}
.ap-confirm{text-align:center;margin-top:14px}
.ap-side{display:inline-flex;flex-direction:column;align-items:center;gap:6px;background:none;border:0;cursor:pointer;color:#111;font-size:15px}
.ap-side .arrow{font-size:28px;animation:pulse 1.2s infinite}
@keyframes pulse{0%,100%{transform:translateX(0)}50%{transform:translateX(6px)}}
.ap-face{font-size:44px;text-align:center;margin-top:16px}
.ap-face.ok{color:#16a34a}
.ap-defer{font-size:12px;color:#4b5563;margin-top:10px}
`;

const applePayPage = (id, p) =>
  shell(
    'Testbetaling – Apple Pay (simuleret)',
    APPLEPAY_CSS,
    `${testBanner('Apple Pay er simuleret her. Rigtig Apple Pay er udskudt, fordi det kræver et offentligt HTTPS-domæne og domæneverificering hos Apple.')}
<div class="phone applepay"><div class="side" aria-hidden="true"></div><div class="screen">
  ${statusBar()}
  <div class="ap-bg"><h2>Madkastellet</h2><p>${escapeHtml(p.description)}</p></div>
  <div class="ap-sheet" role="dialog" aria-label="Apple Pay">
    <div class="ap-top"><span class="ap-logo">Apple&nbsp;Pay</span>
      <form method="post" action="${id}/cancel" style="margin:0"><button class="ap-cancel">Annuller</button></form></div>
    <div class="ap-rows">
      <div class="ap-row"><span>Kort</span><span class="ap-card"><span class="ap-chip" aria-hidden="true"></span>Testkort •••• 1111</span></div>
      <div class="ap-row"><span>Kontakt</span><span>Testgæst</span></div>
    </div>
    <div class="ap-total"><span>Betal Madkastellet</span><b>${kr(p.amountOre)}</b></div>
    <div class="ap-confirm" id="confirm">
      <button class="ap-side" id="side" type="button"><span>Betal med sideknappen</span><span class="arrow" aria-hidden="true">→</span>
        <span style="font-size:12px;color:#6b7280">Bekræft med Face ID (simuleret – tryk her)</span></button>
    </div>
    <div class="ap-face hidden" id="face" aria-live="polite">◎</div>
  </div>
  <div class="sim" style="color:#6b7280;bottom:12px;z-index:2">Simuleret Apple Pay · testbetaling</div>
</div></div>
${approveForm(id)}${testTools(id, 'Afvis (som et afvist kort)')}`,
    `${CLOCK_JS}
const $=(i)=>document.getElementById(i);
$('side').onclick=()=>{$('confirm').classList.add('hidden');const f=$('face');f.classList.remove('hidden');f.textContent='◎';
  setTimeout(()=>{f.textContent='✓';f.classList.add('ok')},900);setTimeout(()=>$('approve').submit(),1500)};`,
  );

const PAGES = { card: cardPage, mobilepay: mobilePayPage, apple_pay: applePayPage };

export function fakeCheckoutRoutes({ gateway }) {
  const r = Router();
  r.get('/fake-gateway/checkout/:id', (req, res) => {
    const p = gateway.payments.get(req.params.id);
    if (!p) throw errors.notFound('Testbetalingen findes ikke.');
    const page = PAGES[p.method] ?? cardPage;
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
