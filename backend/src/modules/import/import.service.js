// Import af kassedata (FR-031, FR-031a, C5, C6, R9). Hver fil importeres i én transaktion:
// SHA-256-tjek, opslag af sales_points.pos_name, ukendte PLU'er som 'other' i pos_items og
// indsættelse i de tre faktatabeller. Hver fil giver én linje: "Importeret", "Allerede
// importeret" eller "Afvist: <årsag>". Importen skriver aldrig i appens tabeller.
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { PosImportError } from '../../adapters/pos/PosImportAdapter.js';
import { formatKr } from '../../lib/money.js';

class Rejected extends Error {}

/**
 * @typedef {{
 *   fileName: string,
 *   status: 'imported' | 'duplicate' | 'rejected',
 *   line: string,
 *   counts?: { monthly: number, daily: number, quarters: number },
 * }} ImportResult
 */

/**
 * @param {{
 *   db: ReturnType<typeof import('../../db/index.js').createDb>,
 *   adapter: import('../../adapters/pos/PosImportAdapter.js').PosImportAdapter,
 *   logger?: import('pino').Logger,
 * }} deps
 */
export function createImportService({ db, adapter, logger }) {
  /**
   * @param {Buffer} buffer
   * @param {string} fileName
   * @returns {Promise<ImportResult>}
   */
  async function importBuffer(buffer, fileName) {
    const name = basename(fileName);
    const sha256 = createHash('sha256').update(buffer).digest('hex');
    const result = (status, text, counts) => ({
      fileName: name,
      status,
      line: `${name}: ${text}`,
      counts,
    });

    try {
      const known = await db.query(`SELECT 1 FROM import_runs WHERE file_sha256 = $1`, [sha256]);
      if (known.rows[0]) return result('duplicate', 'Allerede importeret');

      const batch = await adapter.parse(buffer, name);
      const counts = await db.withTransaction(async (tx) => {
        const sp = await tx.query(`SELECT id FROM sales_points WHERE pos_name = $1`, [
          batch.posName,
        ]);
        if (!sp.rows[0]) {
          throw new Rejected(
            `Ukendt salgssted "${batch.posName}". Opret salgsstedet med dette kassenavn (pos_name) først.`,
          );
        }
        // Samme fil samtidigt i en anden proces: tjek igen inden i transaktionen.
        await tx.query(`SELECT pg_advisory_xact_lock(hashtext('import:' || $1))`, [sha256]);
        const dup = await tx.query(`SELECT 1 FROM import_runs WHERE file_sha256 = $1`, [sha256]);
        if (dup.rows[0]) return null;

        const other = await tx.query(
          `SELECT file_name FROM import_runs WHERE sales_point_id = $1 AND period_month = $2`,
          [sp.rows[0].id, batch.periodMonth],
        );
        if (other.rows[0]) {
          throw new Rejected(
            `${batch.posName} for ${batch.periodMonth.slice(0, 7)} er allerede importeret fra en anden fil ` +
              `("${other.rows[0].file_name}") med et andet indhold`,
          );
        }

        // Fase 2 (R9): salgstal fra PLU rapport Total; kun takeaway-PLU'er, der mangler dér,
        // tages fra takeaway-arket, så intet tælles to gange.
        const takeaway = batch.takeaway ?? { items: [], groupTotal: null };
        const inTotal = new Set(batch.monthly.map((l) => l.plu));
        const monthly = [...batch.monthly, ...takeaway.items.filter((i) => !inTotal.has(i.plu))];

        const { rows: run } = await tx.query(
          `INSERT INTO import_runs (file_name, file_sha256, sales_point_id, period_month,
                                    monthly_rows, daily_rows, quarter_rows)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
          [
            name,
            sha256,
            sp.rows[0].id,
            batch.periodMonth,
            monthly.length,
            batch.daily.length,
            batch.quarters.length,
          ],
        );
        const runId = run[0].id;

        // Takeaway-PLU'erne klassificeres først, med afhentnings-HUB'en fra varenavnet.
        for (const i of takeaway.items) {
          await tx.query(
            `INSERT INTO pos_items (plu_code, item_name, sales_type, pickup_hub_id)
             VALUES ($1, $2, 'takeaway', (SELECT id FROM hubs WHERE code = $3))
             ON CONFLICT (plu_code) DO UPDATE
               SET sales_type = 'takeaway', pickup_hub_id = EXCLUDED.pickup_hub_id,
                   item_name = COALESCE(pos_items.item_name, EXCLUDED.item_name)`,
            [i.plu, i.name, i.pickupHubCode],
          );
        }

        // Alle PLU'er, der optræder, findes i pos_items; nye er "andet salg".
        const items = new Map();
        for (const l of [...batch.monthly, ...batch.daily]) {
          if (!items.has(l.plu) || (!items.get(l.plu) && l.name)) items.set(l.plu, l.name);
        }
        for (const [plu, itemName] of items) {
          if (takeaway.items.some((i) => i.plu === plu)) continue;
          await tx.query(
            `INSERT INTO pos_items (plu_code, item_name, sales_type) VALUES ($1, $2, 'other')
             ON CONFLICT (plu_code) DO UPDATE
               SET item_name = COALESCE(pos_items.item_name, EXCLUDED.item_name)`,
            [plu, itemName],
          );
        }

        for (const l of monthly) {
          await tx.query(
            `INSERT INTO historical_monthly_sales (import_run_id, plu_code, quantity, amount_ore)
             VALUES ($1, $2, $3, $4)`,
            [runId, l.plu, l.quantity, l.amountOre],
          );
        }
        for (const l of batch.daily) {
          await tx.query(
            `INSERT INTO historical_daily_sales (import_run_id, sales_date, plu_code, quantity)
             VALUES ($1, $2, $3, $4)`,
            [runId, l.date, l.plu, l.quantity],
          );
        }
        for (const q of batch.quarters) {
          await tx.query(
            `INSERT INTO historical_quarter_activity (import_run_id, quarter_start_local, transactions)
             VALUES ($1, $2, $3)`,
            [runId, q.start, q.transactions],
          );
        }
        const tq = takeaway.items.reduce((n, i) => n + i.quantity, 0);
        const ta = takeaway.items.reduce((n, i) => n + i.amountOre, 0);
        return {
          takeaway: takeaway.items.length
            ? { quantity: tq, amountOre: ta, groupTotal: takeaway.groupTotal }
            : null,
          monthly: monthly.length,
          daily: batch.daily.length,
          quarters: batch.quarters.length,
        };
      });

      if (!counts) return result('duplicate', 'Allerede importeret');
      let text = `Importeret (${counts.monthly} PLU-linjer, ${counts.daily} dagslinjer, ${counts.quarters} kvarterer)`;
      if (counts.takeaway) {
        const { quantity, amountOre, groupTotal } = counts.takeaway;
        text += `; takeaway ${quantity} stk., ${formatKr(amountOre)}`;
        if (groupTotal) {
          const ok = groupTotal.quantity === quantity && groupTotal.amountOre === amountOre;
          text += ` (varegruppe ${groupTotal.quantity} stk., ${formatKr(groupTotal.amountOre)}: ${ok ? 'stemmer' : 'afviger'})`;
        }
      }
      return result('imported', text, counts);
    } catch (err) {
      if (err instanceof Rejected || err instanceof PosImportError) {
        return result('rejected', `Afvist: ${err.message}`);
      }
      logger?.error({ err, fileName: name }, 'Importen fejlede');
      return result('rejected', `Afvist: uventet fejl (${err.message})`);
    }
  }

  /** Importerer en fil eller alle .xlsx-filer i en mappe (sorteret efter navn). */
  async function importPath(path) {
    const info = await stat(path);
    const files = info.isDirectory()
      ? (await readdir(path))
          .filter((f) => f.toLowerCase().endsWith('.xlsx') && !f.startsWith('~$'))
          .sort()
          .map((f) => join(path, f))
      : [path];
    const results = [];
    for (const file of files) {
      results.push(await importBuffer(await readFile(file), basename(file)));
    }
    return results;
  }

  return { importBuffer, importPath };
}
