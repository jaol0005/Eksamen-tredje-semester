// Fase 2 T059: Læseren af takeaway-arkene (FR-031, R9).
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { readTakeawaySheets } from '../../src/adapters/pos/TakeawaySheetsReader.js';
import {
  TAKEAWAY_EXPECTED,
  buildTakeawayWorkbook,
  buildWorkbook,
} from '../fixtures/build-fixtures.js';

async function load(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  return wb;
}

describe('readTakeawaySheets', () => {
  it('finder takeaway-PLU’erne og udleder pickupHubCode af varenavnet', async () => {
    const result = readTakeawaySheets(await load(await buildTakeawayWorkbook({ inTotal: false })));
    expect(result.items).toEqual(TAKEAWAY_EXPECTED.items);
    expect(result.groupTotal).toEqual({
      quantity: TAKEAWAY_EXPECTED.quantity,
      amountOre: TAKEAWAY_EXPECTED.amountOre,
    });
  });

  it('en fil uden takeaway-ark giver en tom liste', async () => {
    const result = readTakeawaySheets(await load(await buildWorkbook()));
    expect(result).toEqual({ items: [], groupTotal: null });
  });
});
