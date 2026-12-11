import { describe, expect, it, vi } from 'vitest';
import { FakePaymentGateway } from '../../src/adapters/payment-gateway/FakePaymentGateway.js';
import { PaymentService } from '../../src/modules/payments/payment.service.js';
import { NetsGateway } from '../../src/adapters/payment-gateway/NetsGateway.js';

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
      if (sql.includes("UPDATE takeaway_orders SET status='paid'")) { payment.takeawayStatus='paid'; return { rows: [] }; }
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
  it('trækker ikke en reservation, når frokostens lukketid er passeret', async () => {
    const { service, gateway } = await setup('approved', {
      receipt_expires_at: new Date('2026-12-10T12:30:00Z'),
      server_time: new Date('2026-12-10T12:31:00Z'),
    });
    const charge = vi.spyOn(gateway, 'charge');
    await expect(service.verifyByPurchaseId('purchase-id')).resolves.toMatchObject({ status: 'pending' });
    expect(charge).not.toHaveBeenCalled();
  });
  it('afstemmer et Nets-reservationssvar og verificerer træk server-til-server', async () => {
    const payment = { id:'payment-id', status:'pending', amount_ore:6190, gateway_payment_id:'nexi-id', gateway_reference:'purchase-id' };
    let charged = false;
    const fetchImpl = vi.fn(async (_url, options) => {
      if (options.method === 'POST') { charged = true; return { ok:true, status:201, json:async () => ({}) }; }
      return { ok:true, status:200, json:async () => ({ payment:{ paymentId:'nexi-id', orderDetails:{ amount:6190, currency:'DKK', reference:'purchase-id' }, summary:{ reservedAmount:6190, chargedAmount:charged ? 6190 : 0 } } }) };
    });
    const gateway = new NetsGateway({ fetchImpl, settings:{ NETS_API_URL:'https://test.api.dibspayment.eu', NETS_API_SECRET:'placeholder', NETS_TIMEOUT_MS:1000 } });
    const service = new PaymentService({ gateway, db:makeDb(payment) });
    await expect(service.verifyByPurchaseId('purchase-id')).resolves.toMatchObject({ status:'confirmed' });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(fetchImpl.mock.calls[1][1].headers['Idempotency-Key']).toBe('payment-id');
  });
  it('bekræfter først efter charge og efterfølgende statusopslag hos gatewayen', async () => {
    const { service, payment, onConfirmed } = await setup();
    await expect(service.verifyByPurchaseId('purchase-id')).resolves.toMatchObject({ status: 'confirmed' });
    expect(payment.status).toBe('confirmed');
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  it.each([['approved','paid'],['declined',undefined],['pending',undefined]])('kombineret bestilling opdaterer kun takeaway ved %s', async (outcome,expected) => {
    const {service,payment}=await setup(outcome,{has_takeaway:true});
    await service.verifyByPurchaseId('purchase-id');
    expect(payment.takeawayStatus).toBe(expected);
  });

  it.each([['declined','declined'],['cancelled','cancelled'],['expired','expired']])('gemmer verificeret %s som failed', async (outcome, reason) => {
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
    [{ currency: 'EUR' }, 'amount_mismatch'],
    [{ gatewayPaymentId: 'another-payment' }, 'amount_mismatch'],
  ])('lader beløbs- eller referenceafvigelser være uafklarede', async (remoteOverride) => {
    const { service } = await setup('approved');
    const gateway = service.gateway;
    const getPayment = gateway.getPayment.bind(gateway);
    gateway.getPayment = async (id) => ({ ...(await getPayment(id)), ...remoteOverride });
    await expect(service.verifyByPurchaseId('purchase-id')).resolves.toMatchObject({ status: 'pending' });
  });

  it('kan verificeres gentagne gange uden dobbelt bekræftelseshook', async () => {
    const { service, onConfirmed } = await setup();
    const results = await Promise.all([service.verifyByPurchaseId('purchase-id'),service.verifyByPurchaseId('purchase-id')]);
    expect(results.map((result) => result.status)).toEqual(['confirmed','confirmed']);
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });
});
