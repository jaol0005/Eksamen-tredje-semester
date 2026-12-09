// Afstemningsjob (R5, FR-014): hvert 30. sekund verificeres betalinger, der har afventet i over
// 20 sekunder, og betalinger, der har afventet i over PENDING_EXPIRY_MINUTES, udløber.
// pg_try_advisory_lock sikrer, at kun én proces arbejder ad gangen.

// Fast nøgle til advisory-låsen ("MADKREC1" som tal).
const LOCK_KEY = 0x4d41444b52454331n;
const VERIFY_AFTER_MS = 20_000;
const INTERVAL_MS = 30_000;
const BATCH_SIZE = 100;

/**
 * @param {{
 *   db: ReturnType<typeof import('../../db/index.js').createDb>,
 *   payments: ReturnType<typeof import('./payment.service.js').createPaymentService>,
 *   clock: { now(): Date },
 *   config: { PENDING_EXPIRY_MINUTES: number },
 *   logger: import('pino').Logger,
 * }} deps
 */
export function createReconcileJob({ db, payments, clock, config, logger }) {
  let timer = null;

  /** Én kørsel. Giver { skipped: true }, hvis en anden kørsel holder låsen. */
  async function runOnce() {
    const client = await db.connect();
    let locked = false;
    try {
      const { rows: lockRows } = await client.query('SELECT pg_try_advisory_lock($1) AS locked', [
        LOCK_KEY.toString(),
      ]);
      locked = lockRows[0].locked;
      if (!locked) return { skipped: true };

      const now = clock.now().getTime();
      const verifyBefore = new Date(now - VERIFY_AFTER_MS);
      const expireBefore = new Date(now - config.PENDING_EXPIRY_MINUTES * 60_000);
      const { rows } = await client.query(
        `SELECT id, created_at FROM payments
          WHERE status = 'pending' AND created_at < $1
          ORDER BY created_at
          LIMIT $2`,
        [verifyBefore, BATCH_SIZE],
      );

      let verified = 0;
      let expired = 0;
      for (const row of rows) {
        try {
          if (row.created_at < expireBefore) {
            await payments.expire(row.id);
            expired++;
          } else {
            await payments.verify(row.id, 'reconcile_job');
            verified++;
          }
        } catch (err) {
          logger.error(
            { err, paymentId: row.id },
            'Afstemningsjobbet kunne ikke afgøre betalingen',
          );
        }
      }
      return { skipped: false, verified, expired };
    } finally {
      if (locked) {
        await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY.toString()]).catch(() => {});
      }
      client.release();
    }
  }

  return {
    runOnce,
    start() {
      if (timer) return;
      timer = setInterval(() => {
        runOnce().catch((err) => logger.error({ err }, 'Afstemningsjobbet fejlede'));
      }, INTERVAL_MS);
      timer.unref();
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}
