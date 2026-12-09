import { describe, expect, it, vi } from 'vitest';
import { FakePaymentGateway } from '../../src/adapters/payment-gateway/FakePaymentGateway.js';
import { PaymentService } from '../../src/modules/payments/payment.service.js';

function makeDb(payment) {
  return {
    async query(sql, values = []) {
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [] };
      if (sql.includes('SELECT p.*, lp.id AS purchase_id')) return { rows: [{ ...payment, purchase_id: 'purchase-id', service_date: '2026-12-09' }] };
      if (sql.includes('SELECT * FROM payments WHERE id=$1 FOR UPDATE')) return { rows: [{ ...payment }] };
      if (sql.includes("UPDATE payments SET status='confirmed'")) {
        if (payment.status !== 'pending') return { rows: [] };
        payment.status = 'confirmed'; payment.confirmed_at = new Date(); return { rows: [{ ...payment }] };
      }
      if (sql.includes("UPDATE payments SET status='failed'")) {
        if (payment.status !== 'pending') return { rows: [] };
        payment.status = 'failed'; payment.failure_reason = values[1]; return { rows: [{ ...payment }] };
      }
      if (sql.includes('SELECT * FROM payments WHERE id=$1')) return { rows: [{ ...payment }] };
      throw new Error(`Uventet SQL i test: ${sql}`);
    },
  };
}

async function setup(outcome = 'approved', overrides = {}) {
  const gateway = new FakePaymentGateway({ nextOutcome: outcome });
  const checkout = await gateway.createPayment({ reference: 'purchase-id', amountOre: 6190 });
  const payment = { id: 'payment-id', status: 'pending', amount_ore: 6190, gateway_payment_id: checkout.gatewayPaymentId,
    gateway_reference: 'purchase-id', ...overrides };
  const onConfirmed = vi.fn();
  return { gateway, payment, service: new PaymentService({ gateway, db: makeDb(payment), onConfirmed }) , onConfirmed };
}

describe('PaymentService', () => {
  it('bekræfter først efter charge og efterfølgende statusopslag hos gatewayen', async () => {
    const { service, payment, onConfirmed } = await setup();
    await expect(service.verifyByPurchaseId('purchase-id')).resolves.toMatchObject({ status: 'confirmed' });
    expect(payment.status).toBe('confirmed');
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  it.each([['declined','declined'],['cancelled','cancelled']])('gemmer verificeret %s som failed', async (outcome, reason) => {
    const { service } = await setup(outcome);
    await expect(service.verifyByPurchaseId('purchase-id')).resolves.toMatchObject({ status: 'failed', failure_reason: reason });
  });

  it.each(['pending','timeout'])('lader %s stå som pending', async (outcome) => {
    const { service } = await setup(outcome);
    await expect(service.verifyByPurchaseId('purchase-id')).resolves.toMatchObject({ status: 'pending' });
  });

  it.each([
    [{ amountOre: 6191 }, 'amount_mismatch'],
    [{ reference: 'another-purchase' }, 'amount_mismatch'],
  ])('afviser beløbs- eller referenceafvigelser', async (remoteOverride, reason) => {
    const { service } = await setup('approved');
    const gateway = service.gateway;
    const getPayment = gateway.getPayment.bind(gateway);
    gateway.getPayment = async (id) => ({ ...(await getPayment(id)), ...remoteOverride });
    await expect(service.verifyByPurchaseId('purchase-id')).resolves.toMatchObject({ status: 'failed', failure_reason: reason });
  });

  it('kan verificeres gentagne gange uden dobbelt bekræftelseshook', async () => {
    const { service, onConfirmed } = await setup();
    const results = await Promise.all([service.verifyByPurchaseId('purchase-id'),service.verifyByPurchaseId('purchase-id')]);
    expect(results.map((result) => result.status)).toEqual(['confirmed','confirmed']);
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });
});
