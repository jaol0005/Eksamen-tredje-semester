// Hjælpeværktøj: viser arkene og de første rækker i en eksportfil (bruges til at forstå formatet).
import ExcelJS from 'exceljs';
const file = process.argv[2];
const maxRows = Number(process.argv[3] ?? 12);
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(file);
for (const ws of wb.worksheets) {
  console.log(`\n=== ${ws.name} (${ws.rowCount} rækker x ${ws.columnCount} kolonner)`);
  for (let r = 1; r <= Math.min(ws.rowCount, maxRows); r += 1) {
    const vals = ws
      .getRow(r)
      .values.slice(1)
      .map((v) => (v && typeof v === 'object' ? (v.result ?? v.text ?? JSON.stringify(v)) : v));
    console.log(r, JSON.stringify(vals));
  }
}
