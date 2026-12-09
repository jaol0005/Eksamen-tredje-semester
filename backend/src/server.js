import app from './app.js';
import { config } from './config.js';
import { closeDatabase, pool } from './db/index.js';
import { logger } from './lib/logger.js';
import { seedDatabase } from '../seed/index.js';
import { startExpiryJob } from './modules/payments/expiry-job.js';

if (config.SEED_ON_START) await seedDatabase();
if (config.TABLEAU_READER_PASSWORD) {
  const { rows } = await pool.query("SELECT format('ALTER ROLE tableau_reader LOGIN PASSWORD %L', $1) AS statement", [config.TABLEAU_READER_PASSWORD]);
  await pool.query(rows[0].statement);
}
const stopExpiryJob = config.RUN_JOBS ? startExpiryJob() : () => {};

const server = app.listen(config.PORT, '0.0.0.0', () => logger.info({ port: config.PORT }, 'Madkastellet API er startet'));

async function shutdown(signal) {
  logger.info({ signal }, 'API lukker kontrolleret');
  stopExpiryJob();
  server.close(async () => { await closeDatabase(); process.exit(0); });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
