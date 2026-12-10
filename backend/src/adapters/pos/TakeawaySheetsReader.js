// Læser takeaway-arkene i kassesystemets HUB2-filer (fase 2 T062; FR-031, R9):
// - "PLU rapport Take Away Specialities": PLU, varenavn, antal og beløb inkl. moms (i øre).
// - "Take Away Varegruppe rapport": summen, som kun bruges til afstemning.
// Afhentnings-HUB'en udledes af varenavnet med mønsteret HUB[1-3]; ellers null ("Ukendt").
// Kolonnerne findes ud fra overskrifterne som i fase 1; de rigtige filer tjekkes i T004.
import { PosImportError } from './PosImportAdapter.js';
import {
  dataRows,
  findHeader,
  isBlank,
  isTotalRow,
  norm,
  pluOf,
  toOre,
  wholeCount,
} from './xlsx-helpers.js';

export const TAKEAWAY_SHEETS = {
  specialities: 'PLU rapport Take Away Specialities',
  group: 'Take Away Varegruppe rapport',
};

// Excel tillader højst 31 tegn i et arknavn, så 'PLU rapport Take Away Specialities' (34 tegn)
// står afkortet i filerne. Et afkortet navn på mindst 25 tegn genkendes derfor også.
const EXCEL_SHEET_NAME_MAX = 31;
function sheetNamed(wb, name) {
  const target = norm(name);
  return (
    wb.worksheets.find((ws) => {
      const n = norm(ws.name);
      return (
        n === target || (n.length >= 25 && target.startsWith(n) && n.length <= EXCEL_SHEET_NAME_MAX)
      );
    }) ?? null
  );
}

/** 'Dagens varme ret HUB1' → 'HUB1'; ellers null. */
export function pickupHubFromName(name) {
  return /\bHUB([1-3])\b/i.exec(name ?? '')?.[0].toUpperCase() ?? null;
}

/**
 * @param {import('exceljs').Workbook} wb
 * @returns {{ items: { plu: string, name: string | null, quantity: number, amountOre: number, pickupHubCode: string | null }[],
 *             groupTotal: { quantity: number, amountOre: number } | null }}
 */
export function readTakeawaySheets(wb) {
  const sheet = sheetNamed(wb, TAKEAWAY_SHEETS.specialities);
  if (!sheet) return { items: [], groupTotal: null };

  const header = findHeader(sheet, ['plu', 'quantity', 'amount'], ['name']);
  if (!header) {
    throw new PosImportError(
      `Arket "${TAKEAWAY_SHEETS.specialities}" mangler kolonnerne PLU, Antal og Beløb`,
    );
  }
  const byPlu = new Map();
  for (const { rowNumber, values } of dataRows(sheet, header.rowNumber)) {
    const pluCell = values[header.cols.plu];
    const nameCell = header.cols.name ? values[header.cols.name] : null;
    if (isBlank(pluCell) || isTotalRow(pluCell) || isTotalRow(nameCell)) continue;
    const where = `"${TAKEAWAY_SHEETS.specialities}" række ${rowNumber}`;
    const plu = pluOf(pluCell, where);
    const name = String(nameCell ?? '').trim() || null;
    const item = byPlu.get(plu) ?? {
      plu,
      name,
      quantity: 0,
      amountOre: 0,
      pickupHubCode: pickupHubFromName(name),
    };
    item.quantity += wholeCount(values[header.cols.quantity], where);
    item.amountOre += toOre(values[header.cols.amount], where);
    byPlu.set(plu, item);
  }

  let groupTotal = null;
  const groupSheet = sheetNamed(wb, TAKEAWAY_SHEETS.group);
  if (groupSheet) {
    const gh = findHeader(groupSheet, ['quantity', 'amount'], ['group']);
    if (gh) {
      groupTotal = { quantity: 0, amountOre: 0 };
      for (const { rowNumber, values } of dataRows(groupSheet, gh.rowNumber)) {
        const label = gh.cols.group ? values[gh.cols.group] : null;
        if (
          isTotalRow(label) ||
          (isBlank(values[gh.cols.quantity]) && isBlank(values[gh.cols.amount]))
        )
          continue;
        const where = `"${TAKEAWAY_SHEETS.group}" række ${rowNumber}`;
        groupTotal.quantity += wholeCount(values[gh.cols.quantity], where);
        groupTotal.amountOre += toOre(values[gh.cols.amount], where);
      }
    }
  }

  return { items: [...byPlu.values()], groupTotal };
}
