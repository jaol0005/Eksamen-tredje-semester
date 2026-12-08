// Import af historiske kassedata (fase 1 T059, fase 2 T063; FR-026, FR-029).
// - Én databasetransaktion pr. fil; samme fil (SHA-256) importeres kun én gang.
// - Skriver aldrig i payments, lunch_purchases eller takeaway_orders (C5).
// - PLU 378 = frokost intern (medarbejder), PLU 381 = frokost ekstern (gæst); takeaway-varer
//   markeres 'takeaway' (når fase 2's migration findes), øvrige varer 'other'.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { withTransaction } from '../../db/index.js';
import { ExcelExportImportAdapter } from '../../adapters/pos/ExcelExportImportAdapter.js';

export const LUNCH_PLU = { 378: 'internal', 381: 'external' };

async function supportsTakeaway(client) {
  const { rows } = await client.query(
    `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'historical_sales_sales_type_check'`,
  );
  return /takeaway/.test(rows[0]?.def ?? '');
}

function pickupHubCode(name) {
  const m = /HUB ?([123])/i.exec(name);
  return m ? `HUB${m[1]}` : null;
}

export function classify(item, takeawayEnabled) {
  if (LUNCH_PLU[item.plu]) return { salesType: 'lunch', guestType: LUNCH_PLU[item.plu] };
  if (item.takeaway && takeawayEnabled) return { salesType: 'takeaway', guestType: null };
  return { salesType: 'other', guestType: null };
}

export async function importFile(filePath, { adapter = new ExcelExportImportAdapter() } = {}) {
  const bytes = await fs.readFile(filePath);
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');
  const data = await adapter.read(filePath);
  const fileName = path.basename(filePath).normalize('NFC');

  return withTransaction(async (client) => {
    const existing = await client.query(`SELECT id FROM import_runs WHERE file_sha256 = $1`, [sha]);
    if (existing.rows[0]) return { file: fileName, status: 'already_imported' };

    const { rows: outlets } = await client.query(
      `SELECT o.id FROM outlets o JOIN hubs h ON h.id = o.hub_id WHERE h.code = $1 AND o.name = $2`,
      [data.hubCode, data.outletName],
    );
    if (!outlets[0]) throw new Error(`Ukendt salgssted "${data.hubCode} ${data.outletName}" i ${fileName}. Opret det som stamdata først.`);
    const outletId = outlets[0].id;
    const takeawayEnabled = await supportsTakeaway(client);
    const hubIds = Object.fromEntries((await client.query(`SELECT code, id FROM hubs`)).rows.map((r) => [r.code, r.id]));

    const { rows: run } = await client.query(
      `INSERT INTO import_runs (file_name, file_sha256, outlet_id, period_month) VALUES ($1, $2, $3, $4) RETURNING id`,
      [fileName, sha, outletId, data.periodMonth],
    );
    const runId = run[0].id;
    const typeByPlu = new Map();
    let count = 0;

    for (const item of data.monthly) {
      const { salesType, guestType } = classify(item, takeawayEnabled);
      typeByPlu.set(item.plu, { salesType, guestType });
      const pickupHubId = salesType === 'takeaway' ? hubIds[pickupHubCode(item.name)] ?? null : null;
      const cols = takeawayEnabled
        ? [`import_run_id, outlet_id, period_month, plu_code, item_name, sales_type, guest_type, quantity, amount_ore, pickup_hub_id`, '$1,$2,$3,$4,$5,$6,$7,$8,$9,$10']
        : [`import_run_id, outlet_id, period_month, plu_code, item_name, sales_type, guest_type, quantity, amount_ore`, '$1,$2,$3,$4,$5,$6,$7,$8,$9'];
      const params = [runId, outletId, data.periodMonth, item.plu, item.name, salesType, guestType, item.quantity, item.amountOre];
      if (takeawayEnabled) params.push(pickupHubId);
      await client.query(`INSERT INTO historical_sales (${cols[0]}) VALUES (${cols[1]})`, params);
      count += 1;
    }

    // Dagsarkene kan have enkelte dage fra næste måned (takeaway bestilt i forvejen). De tælles
    // med i den fil, hvis periode de ligger i, så de ikke importeres to gange.
    const month = data.periodMonth.slice(0, 7);
    for (const d of data.daily.filter((x) => x.date.startsWith(month))) {
      const t = typeByPlu.get(d.plu) ?? { salesType: 'other', guestType: null };
      await client.query(
        `INSERT INTO historical_daily_sales (import_run_id, outlet_id, sales_date, plu_code, sales_type, guest_type, quantity)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [runId, outletId, d.date, d.plu, t.salesType, t.guestType, d.quantity],
      );
      count += 1;
    }

    for (const q of data.quarters) {
      await client.query(
        `INSERT INTO historical_quarter_activity (import_run_id, outlet_id, period_month, quarter_start_local, transactions, amount_ore)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [runId, outletId, data.periodMonth, q.start, q.transactions, q.amountOre],
      );
      count += 1;
    }

    await client.query(`UPDATE import_runs SET row_count = $2 WHERE id = $1`, [runId, count]);
    return { file: fileName, status: 'imported', rows: count };
  }).catch((err) => {
    if (err.code === '23505') {
      throw new Error(`${fileName}: perioden for dette salgssted er allerede importeret fra en anden fil.`);
    }
    throw err;
  });
}

export async function importFiles(files, opts) {
  const results = [];
  for (const f of files) results.push(await importFile(f, opts));
  return results;
}
