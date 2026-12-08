import { vi } from 'vitest';

// Mandag 14. december 2026 kl. 10.00 dansk tid (09.00 UTC)
export const MONDAY_10 = new Date('2026-12-14T09:00:00Z');
export const MONDAY_1530_UTC = '2026-12-14T14:30:00.000Z'; // 15.30 dansk tid

export function freezeTime(date = MONDAY_10) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(date);
}

export function orderBody(ctx, overrides = {}) {
  const ids = ctx.data.takeawayProductIds;
  return {
    outletId: ctx.data.outletIds['HUB2/Kantinen'],
    pickupAt: MONDAY_1530_UTC,
    paymentMethod: 'card',
    lines: [
      { productId: ids['Dagens varme ret'], quantity: 1 },
      { productId: ids['Sprout'], quantity: 1 },
    ],
    ...overrides,
  };
}

/** Opretter en bestilling som gæst og lader (fake) Nets give udfaldet. */
export async function placeOrder(ctx, email, { outcome = 'approved', verify = true, body = {} } = {}) {
  const res = await ctx.as(email).post('/api/takeaway/orders').send(orderBody(ctx, body));
  if (res.status !== 201) throw new Error(`Bestilling fejlede: ${res.status} ${JSON.stringify(res.body)}`);
  const order = res.body.order;
  const gatewayPaymentId = res.body.checkoutUrl.split('/').pop();
  if (outcome !== 'pending') ctx.gateway.setOutcome(gatewayPaymentId, outcome);
  let verified = null;
  if (verify) verified = await ctx.as(email).post(`/api/takeaway/orders/${order.id}/verify`);
  return { order, gatewayPaymentId, checkoutUrl: res.body.checkoutUrl, verified };
}
