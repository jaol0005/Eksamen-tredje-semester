// Opstart: konfiguration → database → migrationer → testdata → jobs → HTTP (C10).
import { config } from './config.js';
import { initDb, query } from './db/index.js';
import { migrate } from './db/migrate.js';
import { logger } from './lib/logger.js';
import { createApp } from './app.js';
import { createGateway } from './adapters/payment-gateway/index.js';
import { SmtpMailSender } from './adapters/mail/MailSender.js';
import { startPaymentExpiryJob } from './modules/payments/expiry-job.js';
import { seed } from '../seed/index.js';
import { withTransaction } from './db/index.js';

async function ensureTableauReader(cfg) {
  // Rollen oprettes i migration 003 uden login; adgangskoden kommer fra .env og ligger ikke i git (C7).
  if (!cfg.TABLEAU_READER_PASSWORD) return;
  const { rows } = await query(`SELECT 1 FROM pg_roles WHERE rolname = 'tableau_reader'`);
  if (!rows[0]) return;
  const pwd = cfg.TABLEAU_READER_PASSWORD.replaceAll("'", "''");
  await query(`ALTER ROLE tableau_reader WITH LOGIN PASSWORD '${pwd}'`);
}

async function main() {
  const cfg = config();
  initDb(cfg);
  await migrate(cfg.DATABASE_URL, { log: (msg) => logger.debug(msg) });
  logger.info('Migrationer kørt');
  if (cfg.SEED_ON_START) {
    await withTransaction((client) => seed(client));
    logger.info('Testdata indlæst');
  }
  await ensureTableauReader(cfg);

  const gateway = createGateway(cfg);
  const mailSender = new SmtpMailSender({ smtpUrl: cfg.SMTP_URL, from: cfg.MAIL_FROM });
  const { app, paymentService, modules } = createApp({ cfg, gateway, mailSender });

  if (cfg.RUN_JOBS) {
    startPaymentExpiryJob(paymentService);
    modules.takeaway.startJobs?.();
  }

  app.listen(cfg.PORT, () => {
    logger.info({ port: cfg.PORT, gateway: cfg.PAYMENT_GATEWAY }, 'API kører; Swagger UI på /api/docs');
  });
}

main().catch((err) => {
  logger.fatal({ err: { message: err.message } }, 'API kunne ikke starte');
  process.exit(1);
});
