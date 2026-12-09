export class PaymentGateway {
  async createPayment(_payment) { throw new Error('createPayment skal implementeres af gateway-adapteren.'); }
  async getPayment(_gatewayPaymentId) { throw new Error('getPayment skal implementeres af gateway-adapteren.'); }
  async charge(_gatewayPaymentId, _payment) { throw new Error('charge skal implementeres af gateway-adapteren.'); }
}
