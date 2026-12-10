// Fælles hjælpere til at læse kassesystemets Excel-ark (R9): kolonner findes ud fra
// overskrifterne, tal kan være Excel-tal eller dansk tekst, og fejl har en dansk årsag.
import { PosImportError } from './PosImportAdapter.js';

export const HEADERS = {
  group: ['varegruppe', 'gruppe', 'varegruppenavn'],
  plu: ['plu', 'plu nr', 'plu-nr', 'plu nummer', 'varenr', 'varenummer'],
  name: ['varenavn', 'navn', 'tekst', 'beskrivelse', 'vare'],
  quantity: ['antal', 'stk', 'mængde', 'solgt'],
  amount: [
    'beløb',
    'beløb inkl. moms',
    'beløb inkl moms',
    'omsætning',
    'omsætning inkl. moms',
    'total',
    'salg',
  ],
  date: ['dato', 'dag'],
  quarter: ['kvarter', 'tid', 'tidspunkt', 'time', 'interval', 'periode'],
  transactions: ['transaktioner', 'antal transaktioner', 'kunder', 'bonner', 'antal'],
};

export const norm = (v) =>
  String(v ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/:$/, '');

/** Cellens værdi uden formler og rich text. */
export function cellValue(cell) {
  const v = cell?.value;
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    if ('result' in v) return v.result;
    if ('richText' in v) return v.richText.map((r) => r.text).join('');
    if ('text' in v) return v.text;
  }
  return v ?? null;
}

export function rowValues(row) {
  const values = [];
  row.eachCell({ includeEmpty: true }, (cell, col) => {
    values[col] = cellValue(cell);
  });
  return values;
}

export const isTotalRow = (v) => /^(i alt|total|sum|totalt)$/i.test(String(v ?? '').trim());
export const isBlank = (v) => v === null || v === undefined || String(v).trim() === '';

/** Tal fra Excel eller dansk tekst ("1.234,50"). null, hvis det ikke er et tal. */
export function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  let s = v.trim().replace(/\s|kr\.?/gi, '');
  if (s === '') return null;
  if (/^-?\d{1,3}(\.\d{3})*(,\d+)?$/.test(s) || /^-?\d+,\d+$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function wholeCount(v, where) {
  const n = toNumber(v);
  if (n === null || !Number.isInteger(n) || n < 0) {
    throw new PosImportError(
      `Ugyldig værdi "${v ?? ''}" i ${where} (Antal skal være et helt tal ≥ 0)`,
    );
  }
  return n;
}

export function toOre(v, where) {
  const n = toNumber(v);
  if (n === null || n < 0) {
    throw new PosImportError(`Ugyldig værdi "${v ?? ''}" i ${where} (Beløb skal være et tal ≥ 0)`);
  }
  return Math.round(n * 100);
}

export function pluOf(v, where) {
  const s = typeof v === 'number' ? String(v) : String(v ?? '').trim();
  if (!/^[0-9A-Za-z_-]{1,20}$/.test(s)) {
    throw new PosImportError(`Ugyldig værdi "${v ?? ''}" i ${where} (PLU)`);
  }
  return s;
}

export const pad = (n) => String(n).padStart(2, '0');

/** Excel-dato, 'YYYY-MM-DD', 'DD-MM-YYYY' eller 'DD.MM.YYYY' → 'YYYY-MM-DD'. */
export function toIsoDate(v) {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    // exceljs giver datoer som UTC-midnat for kalenderdatoen.
    return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  }
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86_400_000);
    return toIsoDate(d);
  }
  const s = String(v ?? '').trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[-./](\d{1,2})[-./](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  return null;
}

/** '11:00', '11.00', '11:00 - 11:15', Excel-tid (brøk af et døgn) eller Date → 'HH:MM'. */
export function toQuarterStart(v) {
  let h;
  let min;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    h = v.getUTCHours();
    min = v.getUTCMinutes();
  } else if (typeof v === 'number' && v >= 0 && v < 1) {
    const total = Math.round(v * 24 * 60);
    h = Math.floor(total / 60);
    min = total % 60;
  } else {
    const m = /^(?:kl\.?\s*)?(\d{1,2})[:.](\d{2})/i.exec(String(v ?? '').trim());
    if (!m) return null;
    h = Number(m[1]);
    min = Number(m[2]);
  }
  if (h > 23 || min % 15 !== 0) return null;
  return `${pad(h)}:${pad(min)}`;
}

/** Finder overskriftsrækken: den første række, der har alle de krævede kolonner. */
export function findHeader(sheet, required, optional = []) {
  let found = null;
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (found) return;
    const values = rowValues(row).map(norm);
    const cols = {};
    for (const key of [...required, ...optional]) {
      const idx = values.findIndex((v) => HEADERS[key].includes(v));
      if (idx > 0) cols[key] = idx;
    }
    if (required.every((k) => cols[k])) found = { rowNumber, cols, values };
  });
  return found;
}

export function requireSheet(wb, name) {
  const sheet = wb.worksheets.find((ws) => norm(ws.name) === norm(name));
  if (!sheet) throw new PosImportError(`Arket "${name}" mangler i filen`);
  return sheet;
}

export function requireHeader(sheet, required, optional) {
  const header = findHeader(sheet, required, optional);
  if (!header) {
    const names = required.map((k) => HEADERS[k][0]).join(', ');
    throw new PosImportError(`Arket "${sheet.name}" mangler kolonnerne ${names}`);
  }
  return header;
}

export function dataRows(sheet, headerRow) {
  const rows = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber > headerRow) rows.push({ rowNumber, values: rowValues(row) });
  });
  return rows;
}
