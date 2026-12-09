// UTC i databasen og dansk tid (Europe/Copenhagen) i brugerfladen (FR-021, FR-030).
// Danske datoer skrives som 'YYYY-MM-DD'.
export const TIME_ZONE = 'Europe/Copenhagen';

const partsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const WEEKDAYS = ['Søndag', 'Mandag', 'Tirsdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lørdag'];

function wallClock(ts) {
  const parts = Object.fromEntries(
    partsFormatter.formatToParts(new Date(ts)).map((p) => [p.type, p.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

const pad = (n) => String(n).padStart(2, '0');

/** Den danske dato for et tidspunkt, fx '2026-09-15'. */
export function toDanishDate(ts) {
  const w = wallClock(ts);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}

/** Forskellen mellem dansk tid og UTC i millisekunder på tidspunktet. */
function offsetMs(instantMs) {
  const w = wallClock(instantMs);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return asUtc - Math.floor(instantMs / 1000) * 1000;
}

function parseDate(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new TypeError(`Ugyldig dato: ${date}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** UTC-tidspunktet for kl. 00.00.00 dansk tid på datoen. */
function danishMidnight(year, month, day) {
  const guess = Date.UTC(year, month - 1, day);
  // To gennemløb, så skiftet mellem sommer- og vintertid rammes rigtigt.
  let instant = guess - offsetMs(guess);
  instant = guess - offsetMs(instant);
  return new Date(instant);
}

/** Døgnets grænser i UTC for en dansk dato: [start, end). */
export function danishDayBounds(date) {
  const [y, m, d] = parseDate(date);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return {
    start: danishMidnight(y, m, d),
    end: danishMidnight(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate()),
  };
}

/** Klokkeslæt i dansk tid, fx '11.30'. */
export function formatDanishTime(ts) {
  const w = wallClock(ts);
  return `${pad(w.hour)}.${pad(w.minute)}`;
}

/** Dato og klokkeslæt i dansk tid, fx '26.10.2026 kl. 11.30'. */
export function formatDanish(ts) {
  const w = wallClock(ts);
  return `${pad(w.day)}.${pad(w.month)}.${w.year} kl. ${formatDanishTime(ts)}`;
}

/** Ugedagen for en dansk dato, fx 'Onsdag'. */
export function danishWeekday(date) {
  const [y, m, d] = parseDate(date);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}
