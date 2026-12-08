import { FakePaymentGateway } from './FakePaymentGateway.js';
import { NetsGateway } from './NetsGateway.js';

export function createGateway(cfg) {
  if (cfg.PAYMENT_GATEWAY === 'nets') {
    return new NetsGateway({
      apiUrl: cfg.NETS_API_URL,
      secretKey: cfg.NETS_SECRET_KEY,
      timeoutMs: cfg.NETS_TIMEOUT_MS,
      termsUrl: `${cfg.PUBLIC_WEB_URL.replace(/\/$/, '')}/terms`,
    });
  }
  return new FakePaymentGateway({ checkoutBaseUrl: `${cfg.PUBLIC_API_URL.replace(/\/$/, '')}/fake-gateway/checkout` });
}
