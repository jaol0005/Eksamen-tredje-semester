import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireMutationProtection, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { createPurchase, getAvailability, getMenu, listMine, listTickets, purchaseById, verifyPurchase } from './lunch.service.js';
import { pool } from '../../db/index.js';
import { dailyTheme } from '../../lib/daily-theme.js';
import { config } from '../../config.js';
import { danishDate } from '../../lib/time.js';

const router = Router();
const purchaseInput = z.object({ outletId: z.string().uuid(), productId: z.string().uuid(), method: z.enum(['card', 'apple_pay', 'mobilepay']).default('card'), internalCount: z.number().int().min(0).max(1).optional(), externalCount: z.number().int().min(0).max(20).optional(), requestKey: z.string().min(12).max(100).optional(), serviceDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(1).max(8).optional(), takeaway:z.object({quantity:z.number().int().min(1).max(20),pickupAt:z.string().datetime({offset:true})}).strict().optional() }).strict();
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

router.get('/lunch/availability', authenticate, requireRole('guest'), async (request, response) => {
  const id = z.string().uuid().safeParse(request.query.outletId);
  if (!id.success) return response.status(400).json({ code:'INVALID_REQUEST', message:'Vælg et gyldigt salgssted.' });
  return response.json(await getAvailability(id.data));
});

router.post('/lunch/purchases', authenticate, requireMutationProtection, requireRole('guest'), validate(purchaseInput), async (request, response) => {
  const webOrigin = request.auth.isCookie ? request.get('origin') : config.PUBLIC_WEB_URL;
  const result = await createPurchase(request.auth.user, { ...request.body, webOrigin });
  return response.status(result.reused ? 200 : 201).json(result);
});

router.get('/lunch/tickets/mine', authenticate, requireRole('guest'), async (request, response) => {
  response.set('Cache-Control', 'no-store');
  return response.json(await listTickets(request.auth.user));
});
router.get('/lunch/tickets/:ticketId', authenticate, requireRole('guest'), async (request, response) => {
  if (!z.string().uuid().safeParse(request.params.ticketId).success) return response.status(400).json({code:'INVALID_REQUEST',message:'Ugyldig billet.'});
  const ticket = (await listTickets(request.auth.user)).find((item) => item.ticketId === request.params.ticketId);
  if (!ticket) return response.status(404).json({code:'NOT_FOUND',message:'Billetten blev ikke fundet.'});
  response.set('Cache-Control', 'no-store');
  return response.json(ticket.status === 'active' ? {...ticket,theme:dailyTheme(ticket.serviceDate)} : ticket);
});

router.get('/lunch/purchases/mine', authenticate, requireRole('guest'), async (request, response) => response.json(await listMine(request.auth.user)));
router.get('/lunch/purchases/:purchaseId/checkout', authenticate, requireRole('guest'), validate(idInput, 'params'), async (request, response) => {
  const { rows } = await pool.query(`SELECT p.gateway_payment_id,p.checkout_url FROM payments p JOIN lunch_purchases lp ON lp.payment_id=p.id
    WHERE lp.id=$1 AND p.user_id=$2 AND p.status='pending' AND p.gateway='nets_test'`, [request.params.purchaseId, request.auth.user.id]);
  if (!rows[0]?.gateway_payment_id || !config.NETS_CHECKOUT_KEY) return response.status(404).json({ code:'NOT_FOUND', message:'Betalingen er ikke tilgængelig.' });
  response.set('Cache-Control', 'no-store');
  const checkoutMode = rows[0].checkout_url?.startsWith('https://test.checkout.dibspayment.eu/hostedpaymentpage/') ? 'hosted' : 'embedded';
  return response.json({ paymentId: rows[0].gateway_payment_id, checkoutMode,
    ...(checkoutMode === 'hosted' ? { checkoutUrl: rows[0].checkout_url } : { checkoutKey: config.NETS_CHECKOUT_KEY }) });
});
router.get('/lunch/purchases/:purchaseId', authenticate, requireRole('guest'), validate(idInput, 'params'), async (request, response) => response.json(await purchaseById(request.auth.user, request.params.purchaseId)));
router.post('/lunch/purchases/:purchaseId/verify', authenticate, requireMutationProtection, requireRole('guest'), validate(idInput, 'params'), async (request, response) => {
  await verifyPurchase(request.auth.user, request.params.purchaseId);
  const purchase = await purchaseById(request.auth.user, request.params.purchaseId);
  return response.json(purchase.status==='confirmed' ? {...purchase,receiptTheme:dailyTheme(),...(purchase.takeaway?{overviewTheme:dailyTheme()}: {})} : purchase);
});

router.get('/lunch/purchases/:purchaseId/receipt', authenticate, requireRole('guest'), validate(idInput, 'params'), async (request, response) => {
  const purchase = await purchaseById(request.auth.user, request.params.purchaseId);
  if (purchase.status !== 'confirmed') return response.status(409).json({ code: 'PAYMENT_PENDING', message: 'Betalingen er endnu ikke bekræftet.' });
  const matchingTicket = (await listTickets(request.auth.user)).find((ticket) => ticket.purchaseId === purchase.purchaseId && ticket.serviceDate === purchase.serviceDate);
  if (matchingTicket && matchingTicket.status !== 'active') return response.status(410).json({ code:'RECEIPT_EXPIRED', message:'Billetten er ikke aktiv.' });
  if (matchingTicket && matchingTicket.ticketId !== purchase.purchaseId) {
    response.set('Cache-Control', 'no-store');
    return response.json({ ...matchingTicket, theme: dailyTheme(matchingTicket.serviceDate) });
  }
  if (!purchase.canShowReceipt) return response.status(410).json({ code: 'RECEIPT_EXPIRED', message: 'Billet udløbet.' });
  const { rows } = await pool.query(`SELECT p.name AS "productName",pay.amount_ore AS "amountOre",o.name AS outlet,h.name AS hub,lp.service_date AS "serviceDate",pay.confirmed_at AS "paidAt",LEAST(COALESCE(lp.receipt_expires_at,pay.confirmed_at + interval '10 minutes'), (lp.service_date + 1)::timestamp AT TIME ZONE 'Europe/Copenhagen') AS "expiresAt",now() AS "serverTime",pay.gateway AS "paymentGateway"
    FROM lunch_purchases lp JOIN products p ON p.id=lp.product_id JOIN payments pay ON pay.id=lp.payment_id JOIN outlets o ON o.id=pay.outlet_id JOIN hubs h ON h.id=o.hub_id
    WHERE lp.id=$1 AND pay.user_id=$2 AND pay.status='confirmed' AND lp.service_date=(now() AT TIME ZONE 'Europe/Copenhagen')::date AND COALESCE(lp.receipt_expires_at,pay.confirmed_at + interval '10 minutes') > now()`, [request.params.purchaseId,request.auth.user.id]);
  if (!rows[0]) return response.status(410).json({ code:'RECEIPT_EXPIRED', message:'Billet udløbet.' });
  response.set('Cache-Control', 'no-store');
  return response.json({ purchaseId: request.params.purchaseId, internalCount: purchase.internalCount, externalCount: purchase.externalCount, isTest: true, paymentGateway: rows[0].paymentGateway, label: rows[0].paymentGateway === 'fake' ? 'Simuleret testbetaling' : 'Nets-testbetaling', theme: dailyTheme(danishDate()), ...rows[0] });
});

export default router;
