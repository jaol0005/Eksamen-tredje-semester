// Læser kassesystemets Excel-eksport med exceljs (FR-031a, C8, R9).
// - Salgssted og måned står i filnavnet: "<pos_name> YYYY-MM-01 - YYYY-MM-DD.xlsx".
// - Arkene "PLU rapport Total" (antal og beløb inkl. moms pr. PLU), "PLU rapport Total (2)"
//   (antal pr. PLU pr. dag) og "Time rapport" (transaktioner pr. kvarter).
// - Kolonnerne findes ud fra overskrifterne (der kan stå titellinjer over dem). Dagsarket kan være
//   langt (en kolonne "Dato") eller bredt (en kolonne pr. dato).
// - Beløb omregnes til heltal i øre. Kvarterer er dansk klokkeslæt.
// Et manglende ark, en manglende kolonne eller en ugyldig værdi giver PosImportError med en
// dansk årsag, så hele filen afvises.
import ExcelJS from 'exceljs';
import { PosImportError } from './PosImportAdapter.js';
import { readTakeawaySheets } from './TakeawaySheetsReader.js';
import {
  rowValues,
  isTotalRow,
  isBlank,
  wholeCount,
  toOre,
  pluOf,
  toIsoDate,
  toQuarterStart,
  findHeader,
  requireSheet,
  requireHeader,
  dataRows,
} from './xlsx-helpers.js';

export const SHEETS = {
  monthly: 'PLU rapport Total',
  daily: 'PLU rapport Total (2)',
  quarters: 'Time rapport',
};

const FILE_NAME = /^(.+?) (\d{4})-(\d{2})-01 - (\d{4})-(\d{2})-(\d{2})\.xlsx$/i;

/** Salgssted og periode fra filnavnet. */
export function parseFileName(fileName) {
  const base = fileName.split(/[\\/]/).pop();
  const m = FILE_NAME.exec(base);
  if (!m) {
    throw new PosImportError(
      'Filnavnet skal have formen "<salgssted> ÅÅÅÅ-MM-01 - ÅÅÅÅ-MM-DD.xlsx", fx "HUB1 Kantinen 2026-09-01 - 2026-09-30.xlsx"',
    );
  }
  const [, posName, y, mo, y2, mo2, d2] = m;
  const lastDay = new Date(Date.UTC(Number(y), Number(mo), 0)).getUTCDate();
  if (y !== y2 || mo !== mo2 || Number(d2) !== lastDay) {
    throw new PosImportError('Perioden i filnavnet skal være en hel måned (den 1. til den sidste)');
  }
  return { posName: posName.trim(), periodMonth: `${y}-${mo}-01`, lastDate: `${y}-${mo}-${d2}` };
}

/** @implements {import('./PosImportAdapter.js').PosImportAdapter} */
export class XlsxExportAdapter {
  /**
   * @param {Buffer} fileBuffer
   * @param {string} fileName
   * @returns {Promise<import('./PosImportAdapter.js').PosImportBatch>}
   */
  async parse(fileBuffer, fileName) {
    const { posName, periodMonth, lastDate } = parseFileName(fileName);
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(fileBuffer);
    } catch {
      throw new PosImportError('Filen kan ikke læses som en Excel-fil (.xlsx)');
    }

    // Alle tre ark skal findes, før indholdet læses.
    const monthlySheet = requireSheet(wb, SHEETS.monthly);
    const dailySheet = requireSheet(wb, SHEETS.daily);
    const quarterSheet = requireSheet(wb, SHEETS.quarters);

    // Månedstal
    const mh = requireHeader(monthlySheet, ['plu', 'quantity', 'amount'], ['name']);
    const monthlyByPlu = new Map();
    for (const { rowNumber, values } of dataRows(monthlySheet, mh.rowNumber)) {
      const pluCell = values[mh.cols.plu];
      if (isBlank(pluCell) || isTotalRow(pluCell) || isTotalRow(values[mh.cols.name])) continue;
      const where = `"${SHEETS.monthly}" række ${rowNumber}`;
      const plu = pluOf(pluCell, where);
      const line = monthlyByPlu.get(plu) ?? {
        plu,
        name: mh.cols.name ? String(values[mh.cols.name] ?? '').trim() || null : null,
        quantity: 0,
        amountOre: 0,
      };
      line.quantity += wholeCount(values[mh.cols.quantity], where);
      line.amountOre += toOre(values[mh.cols.amount], where);
      monthlyByPlu.set(plu, line);
    }

    // Dagstal: langt format (Dato, PLU, Antal) eller bredt (PLU, Navn, én kolonne pr. dato)
    const dailyByKey = new Map();
    const addDaily = (date, plu, name, quantity, where) => {
      if (!date) throw new PosImportError(`Ugyldig dato i ${where}`);
      if (date < periodMonth || date > lastDate) {
        throw new PosImportError(`Datoen ${date} i ${where} ligger uden for filens måned`);
      }
      const key = `${date}|${plu}`;
      const line = dailyByKey.get(key) ?? { date, plu, name, quantity: 0 };
      line.quantity += quantity;
      dailyByKey.set(key, line);
    };
    const long = findHeader(dailySheet, ['date', 'plu', 'quantity'], ['name']);
    if (long) {
      for (const { rowNumber, values } of dataRows(dailySheet, long.rowNumber)) {
        const pluCell = values[long.cols.plu];
        const dateCell = values[long.cols.date];
        if (isTotalRow(dateCell) || isTotalRow(pluCell)) continue;
        if (isBlank(pluCell) && isBlank(dateCell)) continue;
        const where = `"${SHEETS.daily}" række ${rowNumber}`;
        const name = long.cols.name ? String(values[long.cols.name] ?? '').trim() || null : null;
        addDaily(
          toIsoDate(dateCell),
          pluOf(pluCell, where),
          name,
          wholeCount(values[long.cols.quantity], where),
          where,
        );
      }
    } else {
      const wide = requireHeader(dailySheet, ['plu'], ['name']);
      const headerRow = dailySheet.getRow(wide.rowNumber);
      const raw = rowValues(headerRow);
      const dateCols = [];
      raw.forEach((v, col) => {
        const iso = col !== wide.cols.plu && col !== wide.cols.name ? toIsoDate(v) : null;
        if (iso) dateCols.push([col, iso]);
      });
      if (dateCols.length === 0) {
        throw new PosImportError(
          `Arket "${SHEETS.daily}" har hverken en kolonne "Dato" eller datokolonner`,
        );
      }
      for (const { rowNumber, values } of dataRows(dailySheet, wide.rowNumber)) {
        const pluCell = values[wide.cols.plu];
        if (isBlank(pluCell) || isTotalRow(pluCell)) continue;
        const where = `"${SHEETS.daily}" række ${rowNumber}`;
        const plu = pluOf(pluCell, where);
        const name = wide.cols.name ? String(values[wide.cols.name] ?? '').trim() || null : null;
        for (const [col, iso] of dateCols) {
          if (isBlank(values[col])) continue;
          const q = wholeCount(values[col], `${where}, ${iso}`);
          if (q > 0) addDaily(iso, plu, name, q, where);
        }
      }
    }

    // Kvarterer
    const qh = requireHeader(quarterSheet, ['quarter', 'transactions']);
    const quarters = new Map();
    for (const { rowNumber, values } of dataRows(quarterSheet, qh.rowNumber)) {
      const cell = values[qh.cols.quarter];
      if (isBlank(cell) || isTotalRow(cell)) continue;
      const where = `"${SHEETS.quarters}" række ${rowNumber}`;
      const start = toQuarterStart(cell);
      if (!start) throw new PosImportError(`Ugyldigt kvarter "${cell}" i ${where}`);
      quarters.set(
        start,
        (quarters.get(start) ?? 0) + wholeCount(values[qh.cols.transactions], where),
      );
    }

    if (monthlyByPlu.size === 0) {
      throw new PosImportError(`Arket "${SHEETS.monthly}" har ingen PLU-linjer`);
    }

    return {
      posName,
      periodMonth,
      monthly: [...monthlyByPlu.values()],
      daily: [...dailyByKey.values()].sort(
        (a, b) => a.date.localeCompare(b.date) || a.plu.localeCompare(b.plu),
      ),
      // Fase 2: takeaway-arkene (kun i HUB2-filerne); tom liste uden arkene.
      takeaway: readTakeawaySheets(wb),
      quarters: [...quarters.entries()]
        .map(([start, transactions]) => ({ start, transactions }))
        .sort((a, b) => a.start.localeCompare(b.start)),
    };
  }
}
