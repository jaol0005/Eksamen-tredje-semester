const COPENHAGEN = 'Europe/Copenhagen';

export function danishDate(value = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: COPENHAGEN, year: 'numeric', month: '2-digit', day: '2-digit' }).format(value);
}

export function formatDanishDate(value) {
  const date = typeof value === 'string' ? new Date(`${value}T12:00:00+01:00`) : value;
  return new Intl.DateTimeFormat('da-DK', { timeZone: COPENHAGEN, dateStyle: 'long' }).format(date);
}

export function copenhagenHour(value = new Date()) {
  return Number(new Intl.DateTimeFormat('en', { timeZone: COPENHAGEN, hour: '2-digit', hourCycle: 'h23' }).format(value));
}
