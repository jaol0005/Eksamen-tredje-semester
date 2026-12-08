export function lunchBody(ctx, overrides = {}) {
  return { outletId: ctx.data.outletIds['HUB1/Kantinen'], productId: ctx.data.lunchProductId, method: 'card', ...overrides };
}

export async function buyLunch(ctx, email, { outcome = 'approved', verify = true, body = {} } = {}) {
  const res = await ctx.as(email).post('/api/lunch/purchases').send(lunchBody(ctx, body));
  if (![200, 201].includes(res.status)) throw new Error(`Køb fejlede: ${res.status} ${JSON.stringify(res.body)}`);
  const gatewayPaymentId = res.body.checkoutUrl.split('/').pop();
  if (outcome !== 'pending') ctx.gateway.setOutcome(gatewayPaymentId, outcome);
  const verified = verify ? await ctx.as(email).post(`/api/lunch/purchases/${res.body.purchaseId}/verify`) : null;
  return { started: res.body, status: res.status, gatewayPaymentId, verified };
}
