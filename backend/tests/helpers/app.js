// Laver appen til tests med FakeNetsGateway, et styrbart ur, en mail-adapter i hukommelsen
// og opsamlet log (C11, R12).
import { createApp } from '../../src/app.js';
import { FakeNetsGateway } from '../../src/adapters/payment-gateway/FakeNetsGateway.js';
import { InMemoryMailSender } from '../../src/adapters/mail/InMemoryMailSender.js';
import { createClock } from '../../src/lib/clock.js';
import { createLogCapture } from './log-capture.js';
import { createTestDb, testConfig } from './test-db.js';

/**
 * @param {{
 *   config?: Record<string, string>,
 *   gateways?: Record<string, import('../../src/adapters/payment-gateway/PaymentGateway.js').PaymentGateway>,
 *   now?: Date | string,
 * }} [options]
 */
export function createTestApp(options = {}) {
  const config = testConfig(options.config);
  const db = createTestDb(config);
  const logs = createLogCapture();
  const fake = new FakeNetsGateway();
  const clock = createClock(options.now);
  const mail = new InMemoryMailSender();
  const { app, services } = createApp({
    config,
    db,
    logger: logs.logger,
    clock,
    gateways: { fake, ...options.gateways },
    mail,
    bcryptCost: 4,
  });
  return { app, services, db, config, fake, clock, mail, logs, close: () => db.close() };
}
