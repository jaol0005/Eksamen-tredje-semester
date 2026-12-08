// Bygger en lille eksportfil i samme format som kassesystemets (ark-navne og kolonner som i
// de rigtige filer), så importen kan testes uden Madkastellets data.
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import ExcelJS from 'exceljs';

export async function buildExportFile({
  fileName = 'HUB2 Kantinen 2026-09-01 - 2026-09-30.xlsx',
  monthly = [
    ['378', 'FROKOST / lunch', 10, 'STK', 309.5],
    ['381', 'GÆST / guest', 2, 'STK', 123.8],
    ['379', 'Morgenmad / breakfast', 3, 'STK', 30],
  ],
  daily = {
    header: ['01-09-2026', '02-09-2026'],
    rows: [
      ['378 FROKOST / lunch', 6, 4],
      ['381 GÆST / guest', 2, null],
      ['379 Morgenmad / breakfast', null, 3],
    ],
  },
  takeaway = null,
  quarters = { '11:00': 4, '11:15': 5, '11:30': 9, '12:00': 1 },
  dir,
} = {}) {
  const wb = new ExcelJS.Workbook();
  const fin = wb.addWorksheet('Finans rapport');
  fin.addRow(['Finans rapport']);
  const total = wb.addWorksheet('PLU rapport Total');
  total.addRow([`PLU rapport Total ${fileName}`]);
  total.addRow(['PLU nr.', 'Varetitel', 'Fordeling%', 'Antal', 'Enhed', 'Beløb']);
  for (const [plu, name, qty, unit, amount] of monthly) total.addRow([plu, name, 0, qty, unit, amount]);
  total.addRow(['Bruttoomsætning', null, 1, 0, null, 0]);

  const d = wb.addWorksheet('PLU rapport Total (2)');
  d.addRow(['PLU rapport Total']);
  d.addRow(['PLU nr.', ...daily.header, 'Total antal']);
  for (const row of daily.rows) d.addRow([...row, 0]);
  d.addRow(['Total antal', ...daily.header.map(() => 0), 0]);

  const ta = wb.addWorksheet('PLU rapport Take Away Specialit');
  ta.addRow(['PLU rapport Take Away Specialities']);
  if (takeaway) {
    ta.addRow(['PLU nr.', 'Varetitel', 'Fordeling%', 'Antal', 'Enhed', 'Beløb']);
    for (const [plu, name, qty, amount] of takeaway) ta.addRow([plu, name, 0, qty, 'STK', amount]);
    ta.addRow(['Bruttoomsætning', null, 1, 0, null, 0]);
  } else {
    ta.addRow(['PLU nr.', 'Total antal']);
    ta.addRow(['Total antal', 0]);
  }

  const t = wb.addWorksheet('Time rapport');
  t.addRow(['Time rapport']);
  t.addRow(['Interval', 'Antal', 'Fordeling%', 'Beløb', 'Fordeling%']);
  for (let m = 0; m < 24 * 60; m += 15) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    const end = m + 14;
    const label = `${hh}:${mm} - ${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
    const tx = quarters[`${hh}:${mm}`] ?? 0;
    t.addRow([label, tx, 0, tx * 30, 0]);
  }

  const outDir = dir ?? (await fs.mkdtemp(path.join(os.tmpdir(), 'kassedata-')));
  const file = path.join(outDir, fileName);
  await wb.xlsx.writeFile(file);
  return file;
}
