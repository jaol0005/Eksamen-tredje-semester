// npm run export:tableau (FR-032, R10): skriver hvert view i skemaet reporting som UTF-8-CSV til
// /app/exports/ (mountet som ./exports/). Reserve, hvis Tableau ikke kan forbinde til databasen.
// Filerne har BOM, så Excel og Tableau læser æ, ø og å rigtigt, og decimaler med punktum.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { loadConfig } from '../src/config.js';
import { createDb } from '../src/db/index.js';

const outDir = resolve(process.argv[2] ?? process.env.EXPORT_DIR ?? 'exports');

function csvValue(v) {
  if (v === null || v === undefined) return '';
  let s;
  if (v instanceof Date) s = v.toISOString();
  else if (typeof v === 'object') s = JSON.stringify(v);
  else s = String(v);
  return /[",\r\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const config = loadConfig();
const db = createDb(config, { max: 1 });
try {
  await mkdir(outDir, { recursive: true });
  const { rows: views } = await db.query(
    `SELECT table_name FROM information_schema.views WHERE table_schema = 'reporting' ORDER BY table_name`,
  );
  if (views.length === 0) console.log('Skemaet reporting har ingen views. Er migrationerne kørt?');
  for (const { table_name: name } of views) {
    // Datoer og tidspunkter som tekst, så CSV'en viser dem som i databasen (dansk tid).
    const { rows } = await db.query(
      `SELECT * FROM (SELECT row_to_json(v) AS r FROM reporting.${name} v) x`,
    );
    const columns = (
      await db.query(
        `SELECT column_name FROM information_schema.columns
          WHERE table_schema = 'reporting' AND table_name = $1 ORDER BY ordinal_position`,
        [name],
      )
    ).rows.map((c) => c.column_name);
    const lines = [columns.join(',')];
    for (const { r } of rows) lines.push(columns.map((c) => csvValue(r[c])).join(','));
    const file = join(outDir, `${name}.csv`);
    await writeFile(file, `\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');
    console.log(`${file}: ${rows.length} rækker`);
  }
} finally {
  await db.close();
}
