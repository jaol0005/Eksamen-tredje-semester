// Dansk tid (Europe/Copenhagen) i appen, uanset telefonens tidszone (FR-021, FR-030).
const TIME_ZONE = 'Europe/Copenhagen';

const MONTHS = [
  'januar',
  'februar',
  'marts',
  'april',
  'maj',
  'juni',
  'juli',
  'august',
  'september',
  'oktober',
  'november',
  'december',
];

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

function wallClock(ts: Date) {
  const p = Object.fromEntries(partsFormatter.formatToParts(ts).map((x) => [x.type, x.value]));
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    second: Number(p.second),
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Klokkeslæt med sekunder i dansk tid, fx '11.30.05'. */
export function danishClock(ts: Date): string {
  const w = wallClock(ts);
  return `${pad(w.hour)}.${pad(w.minute)}.${pad(w.second)}`;
}

/** Dagens danske dato, fx '2026-12-10'. */
export function danishToday(now: Date = new Date()): string {
  const w = wallClock(now);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}

/** '2026-12-10' →'10. december 2026' (datoen er allerede dansk). */
export function formatDanishLongDate(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  return `${Number(m[3])}. ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

/** Dato og klokkeslæt i dansk tid, fx '10.12.2026 kl. 11.30'. */
export function formatDanishDateTime(iso: string): string {
  const w = wallClock(new Date(iso));
  return `${pad(w.day)}.${pad(w.month)}.${w.year} kl. ${pad(w.hour)}.${pad(w.minute)}`;
}

/**
 * Millisekunder til næste midnat dansk tid. Skiftet mellem sommer- og vintertid sker kl. 2–3 om
 * natten, så det påvirker ikke midnat.
 */
export function msUntilDanishMidnight(now: Date = new Date()): number {
  const w = wallClock(now);
  const sinceMidnight = ((w.hour * 60 + w.minute) * 60 + w.second) * 1000 + now.getMilliseconds();
  return 86_400_000 - sinceMidnight;
}
