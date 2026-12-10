// T083: Små, anonymiserede kassefiler til importtestene (FR-031a, C11).
// Formatet følger research R9: tre ark ("PLU rapport Total", "PLU rapport Total (2)" og
// "Time rapport") med et par titellinjer over kolonneoverskrifterne, som i kassesystemets
// eksport. Kør `node tests/fixtures/build-fixtures.js` for at skrive filerne igen.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';

export const FIXTURE_DIR = dirname(fileURLToPath(import.meta.url));

export const VALID_FILE = 'HUB2 Kantinen 2026-09-01 - 2026-09-30.xlsx';
export const MISSING_SHEET_FILE = 'HUB2 Kantinen 2026-10-01 - 2026-10-31.xlsx';
export const UNKNOWN_SALES_POINT_FILE = 'HUB9 Ukendt 2026-09-01 - 2026-09-30.xlsx';
export const INVALID_VALUE_FILE = 'HUB3 Kantinen 2026-09-01 - 2026-09-30.xlsx';

// Kendte summer i den gyldige fil.
export const EXPECTED = {
  monthly: {
    378: { quantity: 400, amountOre: 1_238_000 }, // 400 × 30,95 kr.
    381: { quantity: 250, amountOre: 1_547_500 }, // 250 × 61,90 kr.
    9001: { quantity: 120, amountOre: 240_000 }, // ukendt PLU (kaffe) → "other"
  },
  daily: { 378: 400, 381: 250, 9001: 120 },
  dailyRows: 20 + 10 + 5,
  quarters: [
    ['10:45', 5],
    ['11:00', 40],
    ['11:15', 62],
    ['11:30', 81],
    ['11:45', 77],
    ['12:00', 70],
    ['12:15', 51],
    ['12:30', 30],
    ['12:45', 18],
    ['13:00', 9],
    ['13:15', 6],
    ['13:30', 3],
    ['13:45', 1],
  ],
};

/** Hverdagene i september 2026 (de første n). */
function weekdays(n) {
  const days = [];
  for (let d = 1; days.length < n; d++) {
    const date = new Date(Date.UTC(2026, 8, d));
    if (date.getUTCDay() !== 0 && date.getUTCDay() !== 6) days.push(date);
  }
  return days;
}

function addTitle(sheet, title, period) {
  sheet.addRow([title]);
  sheet.addRow([`Periode: ${period}`]);
  sheet.addRow([]);
}

/**
 * Bygger en arbejdsbog. Varianterne bruges til de ugyldige filer.
 * @param {{ omitSheet?: string, badQuantity?: boolean, amountDelta?: number }} [variant]
 */
export async function buildWorkbook(variant = {}) {
  const wb = new ExcelJS.Workbook();
  const period = '01-09-2026 - 30-09-2026';

  if (variant.omitSheet !== 'PLU rapport Total') {
    const total = wb.addWorksheet('PLU rapport Total');
    addTitle(total, 'PLU rapport Total', period);
    total.addRow(['PLU', 'Varenavn', 'Antal', 'Beløb']);
    total.addRow([378, 'Frokost intern', 400, 12380 + (variant.amountDelta ?? 0)]);
    total.addRow([381, 'Frokost ekstern', variant.badQuantity ? 'mange' : 250, 15475]);
    total.addRow([9001, 'Kaffe', 120, 2400]);
    total.addRow(['I alt', '', 770, 30255]);
  }

  if (variant.omitSheet !== 'PLU rapport Total (2)') {
    const daily = wb.addWorksheet('PLU rapport Total (2)');
    addTitle(daily, 'PLU rapport Total (2)', period);
    daily.addRow(['Dato', 'PLU', 'Varenavn', 'Antal']);
    for (const date of weekdays(20)) daily.addRow([date, 378, 'Frokost intern', 20]);
    for (const date of weekdays(10)) daily.addRow([date, 381, 'Frokost ekstern', 25]);
    for (const date of weekdays(5)) daily.addRow([date, 9001, 'Kaffe', 24]);
  }

  if (variant.omitSheet !== 'Time rapport') {
    const time = wb.addWorksheet('Time rapport');
    addTitle(time, 'Time rapport', period);
    time.addRow(['Kvarter', 'Transaktioner']);
    for (const [start, n] of EXPECTED.quarters) {
      const [h, m] = start.split(':').map(Number);
      const end = `${String(h + Math.floor((m + 15) / 60)).padStart(2, '0')}:${String((m + 15) % 60).padStart(2, '0')}`;
      time.addRow([`${start} - ${end}`, n]);
    }
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}

// --- Fase 2 T058: takeaway-arkene (research R9). Ligger i tests/fixtures/takeaway/, fordi
// filnavnene ikke følger kassefilernes format; testene importerer dem med et gyldigt filnavn. ---
export const TAKEAWAY_DIR = join(FIXTURE_DIR, 'takeaway');
export const TAKEAWAY_IN_TOTAL_FILE = 'kassedata-takeaway-i-total.xlsx';
export const TAKEAWAY_ONLY_SHEETS_FILE = 'kassedata-takeaway-kun-ark.xlsx';

export const TAKEAWAY_EXPECTED = {
  items: [
    {
      plu: '5101',
      name: 'Dagens varme ret HUB1',
      quantity: 30,
      amountOre: 120_000,
      pickupHubCode: 'HUB1',
    },
    {
      plu: '5302',
      name: 'Dagens vegetarret HUB3',
      quantity: 20,
      amountOre: 80_000,
      pickupHubCode: 'HUB3',
    },
    { plu: '5401', name: 'Globetrotter', quantity: 15, amountOre: 60_000, pickupHubCode: null },
    { plu: '5404', name: 'Dagens kage', quantity: 10, amountOre: 25_000, pickupHubCode: null },
  ],
  quantity: 75,
  amountOre: 285_000,
};

/**
 * En HUB2-fil med takeaway-arkene. inTotal: takeaway-PLU'erne står også i PLU rapport Total.
 * @param {{ inTotal: boolean }} options
 */
export async function buildTakeawayWorkbook({ inTotal }) {
  const wb = new ExcelJS.Workbook();
  const period = '01-10-2026 - 31-10-2026';
  const kr = (ore) => ore / 100;

  const total = wb.addWorksheet('PLU rapport Total');
  addTitle(total, 'PLU rapport Total', period);
  total.addRow(['PLU', 'Varenavn', 'Antal', 'Beløb']);
  total.addRow([378, 'Frokost intern', 100, 3095]);
  total.addRow([381, 'Frokost ekstern', 50, 3095]);
  if (inTotal) {
    for (const i of TAKEAWAY_EXPECTED.items)
      total.addRow([Number(i.plu), i.name, i.quantity, kr(i.amountOre)]);
  }

  const daily = wb.addWorksheet('PLU rapport Total (2)');
  addTitle(daily, 'PLU rapport Total (2)', period);
  daily.addRow(['Dato', 'PLU', 'Varenavn', 'Antal']);
  daily.addRow([new Date(Date.UTC(2026, 9, 1)), 378, 'Frokost intern', 100]);
  daily.addRow([new Date(Date.UTC(2026, 9, 1)), 381, 'Frokost ekstern', 50]);

  const time = wb.addWorksheet('Time rapport');
  addTitle(time, 'Time rapport', period);
  time.addRow(['Kvarter', 'Transaktioner']);
  time.addRow(['11:30 - 11:45', 150]);

  const specialities = wb.addWorksheet('PLU rapport Take Away Specialities');
  addTitle(specialities, 'PLU rapport Take Away Specialities', period);
  specialities.addRow(['PLU', 'Varenavn', 'Antal', 'Beløb']);
  for (const i of TAKEAWAY_EXPECTED.items)
    specialities.addRow([Number(i.plu), i.name, i.quantity, kr(i.amountOre)]);
  specialities.addRow(['I alt', '', TAKEAWAY_EXPECTED.quantity, kr(TAKEAWAY_EXPECTED.amountOre)]);

  const group = wb.addWorksheet('Take Away Varegruppe rapport');
  addTitle(group, 'Take Away Varegruppe rapport', period);
  group.addRow(['Varegruppe', 'Antal', 'Beløb']);
  group.addRow(['Take Away', TAKEAWAY_EXPECTED.quantity, kr(TAKEAWAY_EXPECTED.amountOre)]);

  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Skriver de fire filer til tests/fixtures/. */
export async function buildFixtures(dir = FIXTURE_DIR) {
  await mkdir(dir, { recursive: true });
  const files = [
    [VALID_FILE, {}],
    [MISSING_SHEET_FILE, { omitSheet: 'Time rapport' }],
    // Andet indhold end den gyldige fil, så den ikke genkendes som samme fil (SHA-256).
    [UNKNOWN_SALES_POINT_FILE, { amountDelta: 1 }],
    [INVALID_VALUE_FILE, { badQuantity: true }],
  ];
  for (const [name, variant] of files) {
    await writeFile(join(dir, name), await buildWorkbook(variant));
  }
  await mkdir(join(dir, 'takeaway'), { recursive: true });
  await writeFile(
    join(dir, 'takeaway', TAKEAWAY_IN_TOTAL_FILE),
    await buildTakeawayWorkbook({ inTotal: true }),
  );
  await writeFile(
    join(dir, 'takeaway', TAKEAWAY_ONLY_SHEETS_FILE),
    await buildTakeawayWorkbook({ inTotal: false }),
  );
  return files.map(([name]) => join(dir, name));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const written = await buildFixtures();
  for (const f of written) console.log(`Skrevet: ${f}`);
}
