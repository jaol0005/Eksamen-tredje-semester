// Den simulerede MobilePay- og Apple Pay-skærm (FR-017, FR-017a, C2, C7, R15).
// Gæsten (logget ind, kun ejeren; andre får 404):
// - GET    /api/payments/simulated/{id}            data til skærmen (Apple Pay: approvalUrl til telefonen)
// - POST   /api/payments/simulated/{id}/authorize  MobilePay: nummer + swipe; Apple Pay: confirmation
// - POST   /api/payments/simulated/{id}/decline    afvis (til demoen)
// Telefonen (uden login, via linket i approvalUrl; kun Apple Pay; tilføjet 2026-12-09):
// - GET    /api/payments/simulated/link/{linkToken}
// - POST   /api/payments/simulated/link/{linkToken}/authorize   "Betal med Face ID"
// - POST   /api/payments/simulated/link/{linkToken}/decline     "Annullér"
// Godkendelse ændrer kun den simulerede gateway; betalingen bekræftes først af verify() (C2).
// Mobilnummeret valideres, men gemmes og logges ikke.
import { Router } from 'express';
import { z } from 'zod';
import { NotFoundError } from '../../http/errors.js';
import { parseOrThrow, validate } from '../../http/validate.js';
import { CHANNEL_BANNERS, TEST_BANNER } from './payment.service.js';

const METHOD_LABEL = { mobilepay: 'MobilePay', apple_pay: 'Apple Pay' };

const params = z.object({ simulatedPaymentId: z.uuid() }).strict();
const linkParams = z.object({ linkToken: z.string().min(1).max(2000) }).strict();

const mobilePayBody = z
  .object({
    phoneNumber: z.string().regex(/^[0-9]{8}$/, 'Mobilnummeret skal have 8 cifre.'),
    swipeConfirmed: z.literal(true),
  })
  .strict();

const applePayBody = z.object({ confirmation: z.enum(['double_tap', 'biometric']) }).strict();

/**
 * @param {{
 *   db: ReturnType<typeof import('../../db/index.js').createDb>,
 *   auth: ReturnType<typeof import('../../http/auth.js').createAuth>,
 *   payments: ReturnType<typeof import('./payment.service.js').createPaymentService>,
 *   simulated: import('../../adapters/payment-gateway/SimulatedWalletGateway.js').SimulatedWalletGateway,
 *   walletLinks: ReturnType<typeof import('./wallet-link.js').createWalletLinks>,
 * }} deps
 */
export function createSimulatedRoutes({ db, auth, payments, simulated, walletLinks }) {
  const router = Router();

  async function load(id) {
    const { rows } = await db.query(
      `SELECT s.*, p.user_id, p.purpose, p.status AS payment_status, sp.name AS sales_point_name
         FROM simulated_gateway_payments s
         JOIN payments p ON p.id = s.payment_id
         JOIN sales_points sp ON sp.id = p.sales_point_id
        WHERE s.id = $1`,
      [id],
    );
    return rows[0] ?? null;
  }

  /** Den simulerede betaling, hvis brugeren ejer den; ellers 404. */
  async function loadOwned(id, user) {
    const row = await load(id);
    if (!row || row.user_id !== user.id) throw new NotFoundError('Betalingen findes ikke.');
    return row;
  }

  /** Den simulerede Apple Pay-betaling bag et gyldigt telefon-link; ellers 404 eller 410. */
  async function loadByLink(token) {
    const row = await load(walletLinks.verify(token));
    if (!row || row.method !== 'apple_pay') {
      throw new NotFoundError('Linket er ugyldigt. Brug linket eller QR-koden fra appen.');
    }
    return row;
  }

  async function toDto(row, { withApprovalUrl = false } = {}) {
    const links = await payments.checkoutLinks({ id: row.payment_id, purpose: row.purpose });
    return {
      simulatedPaymentId: row.id,
      purchaseId: links.recordId,
      method: row.method,
      amountOre: row.amount_ore,
      status: row.status,
      label: `${METHOD_LABEL[row.method]} (simuleret) – Testbetaling`,
      banners: [TEST_BANNER, CHANNEL_BANNERS.simulated],
      returnUrl: links.returnUrl,
      salesPoint: row.sales_point_name,
      approvalUrl:
        withApprovalUrl && row.method === 'apple_pay' && row.status === 'created'
          ? walletLinks.urlFor(row.id)
          : null,
    };
  }

  // --- Telefonen: uden login, via linket ---

  router.get(
    '/payments/simulated/link/:linkToken',
    validate({ params: linkParams }),
    async (req, res) => {
      res.json(await toDto(await loadByLink(req.validated.params.linkToken)));
    },
  );

  router.post(
    '/payments/simulated/link/:linkToken/authorize',
    validate({ params: linkParams }),
    async (req, res) => {
      const row = await loadByLink(req.validated.params.linkToken);
      parseOrThrow(applePayBody, req.body, 'Godkend med "Betal med Face ID" på arket.');
      const updated = await simulated.authorize(row.id);
      res.json(await toDto({ ...row, ...updated }));
    },
  );

  router.post(
    '/payments/simulated/link/:linkToken/decline',
    validate({ params: linkParams }),
    async (req, res) => {
      const row = await loadByLink(req.validated.params.linkToken);
      const updated = await simulated.decline(row.id);
      res.json(await toDto({ ...row, ...updated }));
    },
  );

  // --- Gæsten i appen ---

  const guest = auth.requireRole('guest');

  router.get(
    '/payments/simulated/:simulatedPaymentId',
    guest,
    validate({ params }),
    async (req, res) => {
      const row = await loadOwned(req.validated.params.simulatedPaymentId, req.user);
      res.json(await toDto(row, { withApprovalUrl: true }));
    },
  );

  router.post(
    '/payments/simulated/:simulatedPaymentId/authorize',
    guest,
    validate({ params }),
    async (req, res) => {
      const row = await loadOwned(req.validated.params.simulatedPaymentId, req.user);
      // Kroppen afhænger af metoden: MobilePay kræver nummer og swipe, Apple Pay en bekræftelse.
      // Nummeret bruges kun til valideringen og gemmes eller logges ikke (FR-017a, C7).
      if (row.method === 'mobilepay') {
        parseOrThrow(
          mobilePayBody,
          req.body,
          'Indtast et mobilnummer med 8 cifre, og swipe "Swipe for at betale" helt ud.',
        );
      } else {
        parseOrThrow(applePayBody, req.body, 'Godkend med "Betal med Face ID" på arket.');
      }
      const updated = await simulated.authorize(row.id);
      res.json(await toDto({ ...row, ...updated }));
    },
  );

  router.post(
    '/payments/simulated/:simulatedPaymentId/decline',
    guest,
    validate({ params }),
    async (req, res) => {
      const row = await loadOwned(req.validated.params.simulatedPaymentId, req.user);
      const updated = await simulated.decline(row.id);
      res.json(await toDto({ ...row, ...updated }));
    },
  );

  return router;
}
