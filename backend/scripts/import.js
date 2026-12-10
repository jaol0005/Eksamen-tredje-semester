// npm run import -- <fil|mappe> [<fil|mappe> …] (FR-031, R9).
// I Docker: docker compose exec api npm run import -- /data/kassedata
// Skriver én linje pr. fil: "Importeret", "Allerede importeret" eller "Afvist: <årsag>".
import { XlsxExportAdapter } from '../src/adapters/pos/XlsxExportAdapter.js';
import { loadConfig } from '../src/config.js';
import { createDb } from '../src/db/index.js';
import { createImportService } from '../src/modules/import/import.service.js';

const paths = process.argv.slice(2);
if (paths.length === 0) {
  console.error('Angiv en fil eller en mappe, fx: npm run import -- /data/kassedata');
  process.exit(2);
}

const config = loadConfig();
const db = createDb(config, { max: 1 });
const importer = createImportService({ db, adapter: new XlsxExportAdapter() });

let rejected = 0;
try {
  for (const path of paths) {
    let results;
    try {
      results = await importer.importPath(path);
    } catch (err) {
      console.log(
        `${path}: Afvist: filen eller mappen kan ikke læses (${err.code ?? err.message})`,
      );
      rejected++;
      continue;
    }
    if (results.length === 0) console.log(`${path}: ingen .xlsx-filer`);
    for (const r of results) {
      console.log(r.line);
      if (r.status === 'rejected') rejected++;
    }
  }
} finally {
  await db.close();
}
process.exit(rejected > 0 ? 1 : 0);
