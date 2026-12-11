// Job hver time: om søndagen hentes næste uges menu fra menukilden (feedback 11/12).
// Ved fejl prøver jobbet igen næste time.
import { logger } from '../../lib/logger.js';

export function startWeeklyMenuJob(svc, { intervalMs = 60 * 60_000 } = {}) {
  const tick = async () => {
    try {
      if (await svc.runSundayFetch()) logger.info('Næste uges menu er hentet');
    } catch (err) {
      logger.error({ err: { message: err.message } }, 'Hentning af næste uges menu fejlede');
    }
  };
  tick();
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
