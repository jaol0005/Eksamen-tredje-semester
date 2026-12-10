// "Ikke afhentet"-jobbet (FR-023, C10, R6): bestillinger, der er betalt eller klar, men ikke
// udleveret på afhentningsdagen, bliver not_collected efter kl. 00.00 dansk tid. Kører hvert 5.
// minut i API-processen. pg_try_advisory_xact_lock sikrer, at kun én kørsel arbejder ad gangen.
import { toDanishDate } from '../../lib/time.js';

const INTERVAL_MS = 5 * 60 * 1000;

/**
 * @param {{ db: any, clock: { now(): Date }, logger?: import('pino').Logger }} deps
 */
export function createNotCollectedJob({ db, clock, logger }) {
  let timer = null;

  /** Én kørsel. Giver { skipped: true }, hvis en anden kørsel holder låsen. */
  async function runOnce() {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const lock = await client.query(
        `SELECT pg_try_advisory_xact_lock(hashtext('takeaway:not-collected-job')) AS ok`,
      );
      if (!lock.rows[0].ok) {
        await client.query('ROLLBACK');
        return { skipped: true, updated: 0 };
      }
      const now = clock.now();
      const { rows } = await client.query(
        `WITH due AS (
           SELECT id, fulfilment_status AS old FROM takeaway_orders
            WHERE fulfilment_status IN ('paid', 'ready') AND pickup_date < $1
            FOR UPDATE
         ), upd AS (
           UPDATE takeaway_orders o SET fulfilment_status = 'not_collected'
             FROM due WHERE o.id = due.id
           RETURNING o.id, due.old
         )
         INSERT INTO takeaway_status_changes (order_id, from_status, to_status, actor, changed_at)
         SELECT id, old, 'not_collected', 'system', $2 FROM upd
         RETURNING order_id`,
        [toDanishDate(now), now],
      );
      await client.query('COMMIT');
      if (rows.length)
        logger?.info({ count: rows.length }, 'Takeaway: bestillinger sat til Ikke afhentet');
      return { skipped: false, updated: rows.length };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      logger?.error({ err }, 'Takeaway: "Ikke afhentet"-jobbet fejlede');
      throw err;
    } finally {
      client.release();
    }
  }

  return {
    runOnce,
    start() {
      if (timer) return;
      timer = setInterval(() => runOnce().catch(() => {}), INTERVAL_MS);
      timer.unref?.();
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}
