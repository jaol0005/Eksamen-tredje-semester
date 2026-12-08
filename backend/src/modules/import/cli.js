// CLI: npm run import -- /data/kassedata  (en mappe eller enkelte .xlsx-filer)
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../../config.js';
import { initDb, closeDb } from '../../db/index.js';
import { importFile } from './import.service.js';

const args = process.argv.slice(2);
const files = args.flatMap((a) =>
  fs.statSync(a).isDirectory()
    ? fs
        .readdirSync(a)
        .filter((f) => f.endsWith('.xlsx'))
        .map((f) => path.join(a, f))
    : [a],
);
if (files.length === 0) {
  console.error('Angiv en eller flere .xlsx-filer eller en mappe, fx: npm run import -- /data/kassedata');
  process.exit(1);
}

initDb(config());
let failed = 0;
for (const f of files) {
  try {
    const r = await importFile(f);
    console.log(r.status === 'imported' ? `Importeret: ${r.file} (${r.rows} rækker)` : `Allerede importeret: ${r.file}`);
  } catch (err) {
    failed += 1;
    console.error(`Fejl: ${path.basename(f)}: ${err.message}`);
  }
}
await closeDb();
process.exit(failed ? 1 : 0);
