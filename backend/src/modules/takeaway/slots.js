// Afhentningstidspunkter (FR-005, FR-006, research.md R4). Beregnes i dansk tid ud fra
// takeaway_settings og gemmes/returneres som UTC.
import { addDaysToDate, danishDate, danishLocalToUtc, danishTimeOfDay, danishWeekday, minutesOfDay } from '../../lib/time.js';

const hhmm = (t) => String(t).slice(0, 5);

/** Er datoen en åbningsdag inden for horisonten (i dag + horizonDays åbningsdage frem)? */
export function isBookableDate(settings, date, now = new Date()) {
  const today = danishDate(now);
  if (date < today) return false;
  if (!settings.weekdays.includes(danishWeekday(date))) return false;
  let openingDaysAhead = 0;
  for (let d = addDaysToDate(today, 1); d <= date; d = addDaysToDate(d, 1)) {
    if (settings.weekdays.includes(danishWeekday(d))) openingDaysAhead += 1;
    if (openingDaysAhead > settings.horizon_days) return false;
  }
  return true;
}

export function cutoffPassed(settings, date, now = new Date()) {
  return date === danishDate(now) && minutesOfDay(danishTimeOfDay(now)) >= minutesOfDay(hhmm(settings.order_cutoff));
}

/** Alle intervaller for dagen (uanset om de er passeret). */
export function allSlots(settings, date) {
  const start = minutesOfDay(hhmm(settings.window_start));
  const end = minutesOfDay(hhmm(settings.window_end));
  const out = [];
  for (let m = start; m + settings.slot_minutes <= end; m += settings.slot_minutes) {
    const t = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    out.push(danishLocalToUtc(date, t));
  }
  return out;
}

export function availableSlots(settings, date, now = new Date()) {
  const passed = cutoffPassed(settings, date, now);
  if (passed || !isBookableDate(settings, date, now)) return { date, cutoffPassed: passed, slots: [] };
  return {
    date,
    cutoffPassed: false,
    slots: allSlots(settings, date)
      .filter((s) => s > now)
      .map((s) => s.toISOString()),
  };
}

/**
 * Validerer et ønsket afhentningstidspunkt. Returnerer { ok: true, pickupDate } eller
 * { ok: false, status, code, message } med en dansk besked.
 */
export function validatePickup(settings, pickupAt, now = new Date()) {
  const date = danishDate(pickupAt);
  const isSlot = allSlots(settings, date).some((s) => s.getTime() === pickupAt.getTime());
  if (!settings.weekdays.includes(danishWeekday(date)) || !isSlot) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PICKUP_TIME',
      message: 'Tidspunktet er ikke et ledigt afhentningstidspunkt. Vælg et af de viste tidspunkter.',
    };
  }
  if (!isBookableDate(settings, date, now)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PICKUP_TIME',
      message: 'Dagen kan ikke bestilles endnu eller er passeret. Vælg en af de viste dage.',
    };
  }
  if (cutoffPassed(settings, date, now)) {
    return {
      ok: false,
      status: 409,
      code: 'ORDER_CUTOFF_PASSED',
      message: `Fristen for bestilling til i dag var kl. ${hhmm(settings.order_cutoff).replace(':', '.')}. Vælg en anden dag.`,
    };
  }
  if (pickupAt <= now) {
    return { ok: false, status: 409, code: 'PICKUP_TIME_PASSED', message: 'Tidspunktet er passeret. Vælg et senere tidspunkt.' };
  }
  return { ok: true, pickupDate: date };
}
