import { describe, expect, it } from 'vitest';
import { FakePaymentGateway } from '../../src/adapters/payment-gateway/FakePaymentGateway.js';

describe('FakePaymentGateway', () => {
  it('simulerer reserveret betaling, hvorefter idempotent charge bliver betalt', async () => {
    const gateway = new FakePaymentGateway();
    const checkout = await gateway.createPayment({ reference: 'purchase-a', amountOre: 6190 });
    expect(checkout.gateway).toBe('fake');
    const status = await gateway.getPayment(checkout.gatewayPaymentId);
    expect(status).toMatchObject({ status: 'reserved', reference: 'purchase-a', amountOre: 6190 });
    const charge = await gateway.charge(checkout.gatewayPaymentId, { idempotencyKey: 'payment-a' });
    expect(charge).toMatchObject({ status: 'charged', chargedAmountOre: 6190, reference: 'purchase-a' });
    await expect(gateway.charge(checkout.gatewayPaymentId, { idempotencyKey: 'payment-a' })).resolves.toEqual(charge);
  });

  it.each(['declined', 'cancelled', 'pending'])('returnerer kontrolleret udfald: %s', async (outcome) => {
    const gateway = new FakePaymentGateway({ nextOutcome: outcome });
    const checkout = await gateway.createPayment({ reference: 'purchase-b', amountOre: 3095 });
    await expect(gateway.getPayment(checkout.gatewayPaymentId)).resolves.toMatchObject({ status: outcome });
  });

  it('lader timeout forblive ukendt i stedet for at opfinde en fejlstatus', async () => {
    const gateway = new FakePaymentGateway({ nextOutcome: 'timeout' });
    const checkout = await gateway.createPayment({ reference: 'purchase-c', amountOre: 3095 });
    await expect(gateway.getPayment(checkout.gatewayPaymentId)).rejects.toMatchObject({ code: 'GATEWAY_TIMEOUT' });
  });
});
