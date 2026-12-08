// Job hvert 5. minut: afventende betalinger ældre end 15 minutter annulleres hos Nets og sættes
// 'failed'/'expired'. Idempotent; startes fra server.js (FR-008, FR-011, research-fase1.md R6).
import { logger } from '../../lib/logger.js';

export function startPaymentExpiryJob(paymentService, { intervalMs = 5 * 60_000, maxAgeMinutes = 15 } = {}) {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const expired = await paymentService.expirePending({ maxAgeMinutes });
      if (expired) logger.info({ expired }, 'Afventende betalinger udløbet');
    } catch (err) {
      logger.error({ err: { message: err.message } }, 'Jobbet for afventende betalinger fejlede');
    } finally {
      running = false;
    }
  };
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
