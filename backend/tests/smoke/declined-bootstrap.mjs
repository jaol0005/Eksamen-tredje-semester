// Isoleret testcontainer: kun Fake-gatewayen påvirkes, ikke den lokale app.
import {paymentGateway} from '../../src/adapters/payment-gateway/index.js';
if(typeof paymentGateway.setNextOutcome!=='function') throw new Error('Kræver FakePaymentGateway');
paymentGateway.setNextOutcome('declined');
await import('../../src/server.js');
