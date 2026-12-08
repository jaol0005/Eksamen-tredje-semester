// Interface til Madkastellets kassesystem (C8). I denne version bruges det kun gennem import af
// eksportfiler (ExcelExportImportAdapter); en live-integration kan senere implementere samme
// interface uden at ændre importlogikken.
/* eslint-disable no-unused-vars */
export class PosImportAdapter {
  /**
   * @returns {Promise<{
   *   hubCode: string, outletName: string, periodMonth: string,
   *   monthly: {plu: string, name: string, quantity: number, amountOre: number, takeaway: boolean}[],
   *   daily: {plu: string, date: string, quantity: number}[],
   *   quarters: {start: string, transactions: number, amountOre: number}[],
   * }>}
   */
  async read(source) {
    throw new Error('not implemented');
  }
}
