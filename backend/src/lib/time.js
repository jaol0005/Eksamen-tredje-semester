// Tid: databasen gemmer UTC, brugerfladen viser dansk tid (FR-025, C5).
// Bygget på Intl, så sommer- og vintertid følger tz-databasen og ikke en fast forskydning.
export const TZ = 'Europe/Copenhagen';

const partsFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function danishParts(date) {
  const p = Object.fromEntries(partsFmt.formatToParts(date).map((x) => [x.type, x.value]));
  return p;
}

/** Dansk kalenderdato 'YYYY-MM-DD' for et tidspunkt. */
export function danishDate(date = new Date()) {
  const p = danishParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Dansk klokkeslæt 'HH:MM' for et tidspunkt. */
export function danishTimeOfDay(date = new Date()) {
  const p = danishParts(date);
  return `${p.hour}:${p.minute}`;
}

/** Forskellen mellem dansk tid og UTC i minutter på et givet tidspunkt. */
function offsetMinutes(date) {
  const p = danishParts(date);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - date.getTime()) / 60000);
}

/** Dansk dato + 'HH:MM' → Date i UTC. */
export function danishLocalToUtc(dateStr, timeStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const naive = Date.UTC(y, m - 1, d, hh, mm);
  // To gennemløb håndterer tidspunkter tæt på skiftet mellem sommer- og vintertid.
  let utc = naive - offsetMinutes(new Date(naive)) * 60000;
  utc = naive - offsetMinutes(new Date(utc)) * 60000;
  return new Date(utc);
}

/** 'HH.MM' som det vises i brugerfladen. */
export function formatDanishTime(date) {
  return danishTimeOfDay(date).replace(':', '.');
}

/** ISO-ugedag (mandag = 1 … søndag = 7) for en dansk dato. */
export function danishWeekday(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

export function addDaysToDate(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** 'HH:MM' → minutter efter midnat. */
export function minutesOfDay(timeStr) {
  const [hh, mm] = timeStr.split(':').map(Number);
  return hh * 60 + mm;
}
