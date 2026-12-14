import { config } from '../../config.js';
import { FakePaymentGateway } from './FakePaymentGateway.js';
import { NetsGateway } from './NetsGateway.js';

export const paymentGateway = config.PAYMENT_GATEWAY === 'fake' ? new FakePaymentGateway() : new NetsGateway();
