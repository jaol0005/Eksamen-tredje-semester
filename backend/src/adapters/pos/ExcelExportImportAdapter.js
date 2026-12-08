// Læser kassesystemets eksportfiler (research-fase1.md R8, research.md R8):
//  - "PLU rapport Total": antal og beløb inkl. moms pr. vare for måneden
//  - "PLU rapport Total (2)": antal pr. vare pr. dag
//  - "PLU rapport Take Away Specialit…": takeaway-varer (fase 2)
//  - "Time rapport": transaktioner pr. kvarter for måneden
// HUB, salgssted og måned udledes af filnavnet, fx "HUB1 Kantinen 2026-09-01 - 2026-09-30.xlsx".
import path from 'node:path';
import ExcelJS from 'exceljs';
import { PosImportAdapter } from './PosImportAdapter.js';

const FILE_NAME = /^(HUB\d)\s+(.+?)\s+(\d{4})-(\d{2})-01\s+-\s+\d{4}-\d{2}-\d{2}\.xlsx$/i;

export function parseFileName(filePath) {
  const base = path.basename(filePath).normalize('NFC');
  const m = FILE_NAME.exec(base);
  if (!m) throw new Error(`Filnavnet "${base}" har ikke formatet "HUBx Salgssted ÅÅÅÅ-MM-01 - ÅÅÅÅ-MM-DD.xlsx"`);
  return { hubCode: m[1].toUpperCase(), outletName: m[2], periodMonth: `${m[3]}-${m[4]}-01` };
}

function cellValue(v) {
  if (v && typeof v === 'object') return v.result ?? v.text ?? v.richText?.map((x) => x.text).join('') ?? null;
  return v;
}

function rows(ws) {
  const out = [];
  ws.eachRow({ includeEmpty: false }, (row) => out.push(row.values.slice(1).map(cellValue)));
  return out;
}

const isPlu = (v) => /^\d+$/.test(String(v ?? '').trim());
const toOre = (kr) => Math.round(Number(kr ?? 0) * 100);
const toInt = (v) => (v === null || v === undefined || v === '' ? 0 : Math.round(Number(v)));

function readItemSheet(ws) {
  if (!ws) return [];
  return rows(ws)
    .filter((r) => isPlu(r[0]))
    .map((r) => ({
      plu: String(r[0]).trim(),
      name: String(r[1] ?? '').trim(),
      quantity: toInt(r[3]),
      amountOre: toOre(r[5]),
      marker: r[6],
    }));
}

function readDailySheet(ws) {
  if (!ws) return [];
  const all = rows(ws);
  const header = all.find((r) => String(r[0] ?? '').startsWith('PLU nr'));
  if (!header) return [];
  const dates = header.map((h) => {
    const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String(h ?? ''));
    return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
  });
  const out = [];
  for (const r of all) {
    const plu = String(r[0] ?? '')
      .trim()
      .split(/\s+/)[0];
    if (!isPlu(plu)) continue;
    dates.forEach((date, i) => {
      const q = toInt(r[i]);
      if (date && q !== 0) out.push({ plu, date, quantity: q });
    });
  }
  return out;
}

function readQuarterSheet(ws) {
  if (!ws) return [];
  return rows(ws)
    .map((r) => ({ m: /^(\d{2}:\d{2})\s*-/.exec(String(r[0] ?? '')), r }))
    .filter(({ m }) => m)
    .map(({ m, r }) => ({ start: m[1], transactions: toInt(r[1]), amountOre: toOre(r[3]) }));
}

export class ExcelExportImportAdapter extends PosImportAdapter {
  async read(filePath) {
    const meta = parseFileName(filePath);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(filePath);
    const sheet = (pred) => wb.worksheets.find((ws) => pred(ws.name.trim()));

    const total = readItemSheet(sheet((n) => n === 'PLU rapport Total'));
    const takeaway = readItemSheet(sheet((n) => n.startsWith('PLU rapport Take Away Speci') && !n.endsWith('(2)')));
    const takeawayPlus = new Set(takeaway.map((t) => t.plu));

    // Takeaway-varer står både i totalarket og i takeaway-arket; takeaway-arket er kilden for dem.
    const monthly = [
      ...total.filter((t) => !takeawayPlus.has(t.plu)).map((t) => ({ ...t, takeaway: /take ?away/i.test(String(t.marker ?? '')) })),
      ...takeaway.map((t) => ({ ...t, takeaway: true })),
    ].map(({ marker: _marker, ...rest }) => rest);

    const daily = readDailySheet(sheet((n) => n === 'PLU rapport Total (2)'));
    const takeawayDaily = readDailySheet(sheet((n) => n.startsWith('PLU rapport Take Away Speci') && n.endsWith('(2)')));
    const seen = new Set(daily.map((d) => `${d.plu}|${d.date}`));
    for (const d of takeawayDaily) if (!seen.has(`${d.plu}|${d.date}`)) daily.push(d);

    const quarters = readQuarterSheet(sheet((n) => n === 'Time rapport'));
    return { ...meta, monthly, daily, quarters };
  }
}
