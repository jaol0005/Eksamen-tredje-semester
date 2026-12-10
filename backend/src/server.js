// Starter API'et og afstemningsjobbet og lukker pænt ned ved SIGTERM (C10).
import { SmtpMailSender } from './adapters/mail/SmtpMailSender.js';
import { FakeNetsGateway } from './adapters/payment-gateway/FakeNetsGateway.js';
import { NetsGateway } from './adapters/payment-gateway/NetsGateway.js';
import { SimulatedWalletGateway } from './adapters/payment-gateway/SimulatedWalletGateway.js';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db/index.js';
import { createLogger } from './logger.js';
import { createReconcileJob } from './modules/payments/reconcile-job.js';

const logger = createLogger({ level: process.env.LOG_LEVEL ?? 'info' });

let config;
try {
  config = loadConfig();
} catch (err) {
  logger.fatal(err.message);
  process.exit(1);
}

const db = createDb(config);

// Gateways (T047). Kort går til Nets' testmiljø, eller til FakeNetsGateway når CARD_GATEWAY=fake
// (kun tests og k6). Apple Pay og simuleret MobilePay går til SimulatedWalletGateway.
const gateways = {
  nets: new NetsGateway({ config }),
  simulated: new SimulatedWalletGateway({ db }),
};
if (config.CARD_GATEWAY === 'fake') {
  gateways.fake = new FakeNetsGateway({ defaultScenario: 'charged' });
}

const mail = new SmtpMailSender({ config });
const { app, services } = createApp({ config, db, logger, gateways, mail });

const job = createReconcileJob({
  db,
  payments: services.payments,
  clock: services.clock,
  config,
  logger,
});
if (config.NODE_ENV !== 'test') {
  job.start();
  // Fase 2: "Ikke afhentet"-jobbet for takeaway.
  for (const takeawayJob of services.takeawayJobs) takeawayJob.start();
}

const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT, env: config.NODE_ENV }, "API'et kører");
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Lukker ned …');
  job.stop();
  for (const takeawayJob of services.takeawayJobs) takeawayJob.stop();
  server.close(async () => {
    await db.close().catch(() => {});
    process.exit(0);
  });
  // Tving lukning, hvis forbindelser hænger.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
