// Visning af beløb, datoer og tider. Serveren gemmer UTC; appen viser altid dansk tid (Europe/Copenhagen).
const TZ = 'Europe/Copenhagen';

const kr = new Intl.NumberFormat('da-DK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatKr(ore: number): string {
  return `${kr.format(ore / 100)} kr.`;
}

export function formatDanishTime(iso: string | Date, withSeconds = false): string {
  return new Intl.DateTimeFormat('da-DK', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' } : {}),
    hourCycle: 'h23',
  })
    .format(typeof iso === 'string' ? new Date(iso) : iso)
    .replace(/\./g, ':');
}

/** "mandag 14. december" for en dansk dato (YYYY-MM-DD). */
export function formatDanishDate(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  return new Intl.DateTimeFormat('da-DK', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(d);
}

/** Stort forbogstav, fx i overskrifter ("Mandag 14. december"). */
export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Dato og tid for et UTC-tidspunkt, fx "14.12.2026 15:15". */
export function formatDanishDateTime(iso: string): string {
  const date = new Intl.DateTimeFormat('da-DK', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso));
  return `${date} ${formatDanishTime(iso)}`;
}

/** Den danske kalenderdato (YYYY-MM-DD) for et tidspunkt. */
export function danishToday(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
