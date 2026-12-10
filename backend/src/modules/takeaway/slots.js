// Afhentningsdage og -tidspunkter (FR-005, FR-006, FR-029, research R5).
// - Opsætningen er dansk klokkeslæt; hvert tidspunkt omregnes til UTC for sin dato, så skiftet
//   mellem sommer- og vintertid rammes rigtigt.
// - Et tidspunkt kan vælges, når nu er før dagens frist og før tidspunktet.
// - En dag kan vælges, når den er en åben ugedag, ikke er lukket og har mindst ét tidspunkt, der
//   kan vælges. Horisonten tæller kun sådanne dage (i dag medregnet).
// Serveren laver listen igen ved bestillingen og afviser alt, der ikke står i den (FR-006).
import {
  addDays,
  danishLocalToUtc,
  danishWeekday,
  isoWeekday,
  toDanishDate,
} from '../../lib/time.js';

const MAX_SEARCH_DAYS = 62;

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const fromMinutes = (n) =>
  `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

/**
 * @typedef {{ windowStart: string, windowEnd: string, slotMinutes: number, orderCutoff: string, horizonDays: number }} PickupSettings
 * @typedef {{ pickupAt: Date, timeLocal: string }} Slot
 * @typedef {{ date: string, weekday: string, cutoffAt: Date, slots: Slot[] }} PickupDay
 */

/**
 * @param {PickupSettings} settings
 * @param {number[]} weekdays ISO-ugedage (1 = mandag)
 * @param {string[]} closedDates danske datoer
 * @param {Date} now
 * @returns {PickupDay[]}
 */
export function listPickupDays(settings, weekdays, closedDates, now) {
  const open = new Set(weekdays.map(Number));
  const closed = new Set(closedDates);
  const start = toMinutes(settings.windowStart);
  const end = toMinutes(settings.windowEnd);
  const step = Number(settings.slotMinutes);
  const nowMs = now.getTime();
  const days = [];
  if (open.size === 0 || step <= 0) return days;

  const today = toDanishDate(now);
  for (let i = 0; i < MAX_SEARCH_DAYS && days.length < settings.horizonDays; i++) {
    const date = addDays(today, i);
    if (!open.has(isoWeekday(date)) || closed.has(date)) continue;
    const cutoffAt = danishLocalToUtc(date, settings.orderCutoff);
    if (nowMs >= cutoffAt.getTime()) continue;
    const slots = [];
    for (let m = start; m < end; m += step) {
      const timeLocal = fromMinutes(m);
      const pickupAt = danishLocalToUtc(date, timeLocal);
      if (pickupAt.getTime() > nowMs) slots.push({ pickupAt, timeLocal });
    }
    if (slots.length > 0) days.push({ date, weekday: danishWeekday(date), cutoffAt, slots });
  }
  return days;
}

/**
 * true, hvis pickupAt står i serverens liste lige nu.
 * @param {PickupSettings} settings
 * @param {number[]} weekdays
 * @param {string[]} closedDates
 * @param {Date | string} pickupAt
 * @param {Date} now
 */
export function isSelectable(settings, weekdays, closedDates, pickupAt, now) {
  const target = new Date(pickupAt).getTime();
  if (Number.isNaN(target)) return false;
  const date = toDanishDate(new Date(target));
  const day = listPickupDays(settings, weekdays, closedDates, now).find((d) => d.date === date);
  return Boolean(day?.slots.some((s) => s.pickupAt.getTime() === target));
}
