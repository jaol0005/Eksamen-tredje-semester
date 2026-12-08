// T060 (fase 2): import af takeaway-linjer fra kassedata (FR-029, SC-007, research R8).
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { createTestContext } from '../helpers.js';
import { buildExportFile } from '../fixtures/kassedata.js';
import { importFile, importFiles } from '../../src/modules/import/import.service.js';
import { query } from '../../src/db/index.js';

const ctx = createTestContext();
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

const TAKEAWAY = [
  ['601', 'Homebound HUB2', 5, 200],
  ['602', 'Sprout HUB 3', 2, 80],
  ['603', 'Dagens kage', 1, 40],
];

describe('import af takeaway', () => {
  it('takeaway-linjer markeres takeaway; HUB udledes af varetitlen, ellers NULL', async () => {
    await importFile(await buildExportFile({ takeaway: TAKEAWAY }));
    const { rows } = await query(
      `SELECT s.plu_code, s.sales_type, s.guest_type, s.quantity, s.amount_ore, h.code AS pickup_hub
       FROM historical_sales s LEFT JOIN hubs h ON h.id = s.pickup_hub_id
       WHERE s.sales_type = 'takeaway' ORDER BY s.plu_code`,
    );
    expect(rows).toEqual([
      { plu_code: '601', sales_type: 'takeaway', guest_type: null, quantity: 5, amount_ore: 20000, pickup_hub: 'HUB2' },
      { plu_code: '602', sales_type: 'takeaway', guest_type: null, quantity: 2, amount_ore: 8000, pickup_hub: 'HUB3' },
      { plu_code: '603', sales_type: 'takeaway', guest_type: null, quantity: 1, amount_ore: 4000, pickup_hub: null },
    ]);
  });

  it('v_sales viser historisk takeaway med afhentnings-HUB', async () => {
    await importFile(await buildExportFile({ takeaway: TAKEAWAY }));
    const { rows } = await query(
      `SELECT pickup_hub, quantity FROM reporting.v_sales WHERE source = 'Historisk import' AND sales_type = 'takeaway' ORDER BY quantity DESC`,
    );
    expect(rows).toEqual([
      { pickup_hub: 'HUB2', quantity: 5 },
      { pickup_hub: 'HUB3', quantity: 2 },
      { pickup_hub: null, quantity: 1 },
    ]);
  });

  it('gentaget import giver ingen dubletter, og appdata ændres ikke', async () => {
    const file = await buildExportFile({ takeaway: TAKEAWAY });
    const before = await query(`SELECT count(*)::int AS n FROM takeaway_orders`);
    await importFile(file);
    const again = await importFile(file);
    expect(again.status).toBe('already_imported');
    const { rows } = await query(`SELECT count(*)::int AS n FROM historical_sales WHERE sales_type = 'takeaway'`);
    expect(rows[0].n).toBe(3);
    const after = await query(`SELECT count(*)::int AS n FROM takeaway_orders`);
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });

  const realDir = '/data/kassedata';
  const realFiles = fs.existsSync(realDir)
    ? fs
        .readdirSync(realDir)
        .filter((f) => f.endsWith('.xlsx'))
        .map((f) => path.join(realDir, f))
    : [];

  it.skipIf(realFiles.length < 10)(
    'afstemning mod de rigtige filer: september 1.128 takeaway og 4.510.000 øre',
    async () => {
      await importFiles(realFiles);
      const { rows } = await query(
        `SELECT sum(quantity)::int AS qty, sum(amount_ore)::int AS ore FROM reporting.v_sales
       WHERE source = 'Historisk import' AND sales_type = 'takeaway' AND period_month = '2026-09-01'`,
      );
      expect(rows[0]).toEqual({ qty: 1128, ore: 4510000 });
    },
    120000,
  );
});
