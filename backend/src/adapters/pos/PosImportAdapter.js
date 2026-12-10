// Interfacet for import af kassedata (C8, R9). XlsxExportAdapter læser kassesystemets
// Excel-eksport; et andet kassesystem kan få sin egen adapter uden at ændre importen.

/**
 * @typedef {{ plu: string, name: string | null, quantity: number, amountOre: number }} MonthlyLine
 * @typedef {{ date: string, plu: string, name: string | null, quantity: number }} DailyLine
 * @typedef {{ start: string, transactions: number }} QuarterLine  start = 'HH:MM' dansk tid
 * @typedef {{
 *   posName: string,
 *   periodMonth: string,
 *   monthly: MonthlyLine[],
 *   daily: DailyLine[],
 *   quarters: QuarterLine[],
 * }} PosImportBatch
 *
 * @typedef {{ parse(fileBuffer: Buffer, fileName: string): Promise<PosImportBatch> }} PosImportAdapter
 */

/** En fil, der ikke kan importeres. Beskeden er dansk og vises i importens linje. */
export class PosImportError extends Error {}
