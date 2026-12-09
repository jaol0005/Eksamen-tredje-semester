import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireMutationProtection, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { createPurchase, getMenu, listMine, purchaseById, verifyPurchase } from './lunch.service.js';
import { pool } from '../../db/index.js';
import { danishDate } from '../../lib/time.js';
import { dailyTheme } from '../../lib/daily-theme.js';

const router = Router();
const purchaseInput = z.object({ outletId: z.string().uuid(), productId: z.string().uuid(), method: z.enum(['card', 'apple_pay', 'mobilepay']).default('card') }).strict();
const idInput = z.object({ purchaseId: z.string().uuid() }).strict();

router.get('/products', authenticate, requireRole('guest'), async (request, response) => {
  const { rows } = await pool.query(`SELECT p.id,p.kind,p.name,p.description,pr.amount_ore AS "amountOre"
    FROM products p JOIN prices pr ON pr.product_id=p.id WHERE p.active AND p.kind='lunch' AND pr.guest_type=$1
      AND pr.valid_from<=now() AND (pr.valid_to IS NULL OR pr.valid_to>now()) ORDER BY p.name`, [request.auth.user.confirmed_guest_type]);
  return response.json(rows);
});

router.get('/lunch/menu', authenticate, requireRole('guest'), async (request, response) => {
  const parsed = z.string().uuid().safeParse(request.query.outletId);
  if (!parsed.success) return response.status(400).json({ code: 'INVALID_REQUEST', message: 'Vælg et gyldigt salgssted.' });
  return response.json(await getMenu(request.auth.user, parsed.data));
});

router.post('/lunch/purchases', authenticate, requireMutationProtection, requireRole('guest'), validate(purchaseInput), async (request, response) => {
  const result = await createPurchase(request.auth.user, request.body);
  return response.status(result.reused ? 200 : 201).json(result);
});

router.get('/lunch/purchases/mine', authenticate, requireRole('guest'), async (request, response) => response.json(await listMine(request.auth.user)));
router.get('/lunch/purchases/:purchaseId', authenticate, requireRole('guest'), validate(idInput, 'params'), async (request, response) => response.json(await purchaseById(request.auth.user, request.params.purchaseId)));
router.post('/lunch/purchases/:purchaseId/verify', authenticate, requireMutationProtection, requireRole('guest'), validate(idInput, 'params'), async (request, response) => {
  await verifyPurchase(request.auth.user, request.params.purchaseId);
  return response.json(await purchaseById(request.auth.user, request.params.purchaseId));
});

router.get('/lunch/purchases/:purchaseId/receipt', authenticate, requireRole('guest'), validate(idInput, 'params'), async (request, response) => {
  const purchase = await purchaseById(request.auth.user, request.params.purchaseId);
  if (purchase.status !== 'confirmed') return response.status(409).json({ code: 'PAYMENT_PENDING', message: 'Betalingen er endnu ikke bekræftet.' });
  if (purchase.serviceDate !== danishDate()) return response.status(410).json({ code: 'RECEIPT_EXPIRED', message: 'Betalingsbekræftelsen gælder kun på købsdagen.' });
  const { rows } = await pool.query(`SELECT p.name AS "productName",o.name AS outlet,h.name AS hub,lp.service_date AS "serviceDate",pay.confirmed_at AS "paidAt",pay.gateway AS "paymentGateway"
    FROM lunch_purchases lp JOIN products p ON p.id=lp.product_id JOIN payments pay ON pay.id=lp.payment_id JOIN outlets o ON o.id=pay.outlet_id JOIN hubs h ON h.id=o.hub_id WHERE lp.id=$1`, [request.params.purchaseId]);
  return response.json({ purchaseId: request.params.purchaseId, isTest: true, paymentGateway: rows[0].paymentGateway, label: rows[0].paymentGateway === 'fake' ? 'Simuleret testbetaling' : 'Nets-testbetaling', theme: dailyTheme(), ...rows[0] });
});

export default router;
