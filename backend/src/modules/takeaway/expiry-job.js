// Job hvert 5. minut: betalte og klar bestillinger, hvis afhentningstid er slut, bliver
// "Ikke afhentet" (FR-021, research.md R6). Afventende betalinger håndteres af fase 1's job.
import { logger } from '../../lib/logger.js';

export function startNotCollectedJob(svc, { intervalMs = 5 * 60_000 } = {}) {
  const timer = setInterval(async () => {
    try {
      const n = await svc.markNotCollected();
      if (n) logger.info({ notCollected: n }, 'Takeaway-bestillinger sat til Ikke afhentet');
    } catch (err) {
      logger.error({ err: { message: err.message } }, 'Jobbet for Ikke afhentet fejlede');
    }
  }, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
