// T055: import af kassedata (FR-024, FR-026, SC-007) – med fixture-fil og, hvis de findes,
// afstemning mod de rigtige filer i data/kassedata/.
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

describe('import af kassedata', () => {
  it('PLU 378/381 bliver frokost med gæstetype; HUB og salgssted fra filnavnet', async () => {
    const file = await buildExportFile();
    const result = await importFile(file);
    expect(result.status).toBe('imported');
    const { rows } = await query(
      `SELECT s.plu_code, s.sales_type, s.guest_type, s.quantity, s.amount_ore, s.period_month, o.name, h.code
       FROM historical_sales s JOIN outlets o ON o.id = s.outlet_id JOIN hubs h ON h.id = o.hub_id ORDER BY s.plu_code`,
    );
    expect(rows).toEqual([
      {
        plu_code: '378',
        sales_type: 'lunch',
        guest_type: 'internal',
        quantity: 10,
        amount_ore: 30950,
        period_month: '2026-09-01',
        name: 'Kantinen',
        code: 'HUB2',
      },
      {
        plu_code: '379',
        sales_type: 'other',
        guest_type: null,
        quantity: 3,
        amount_ore: 3000,
        period_month: '2026-09-01',
        name: 'Kantinen',
        code: 'HUB2',
      },
      {
        plu_code: '381',
        sales_type: 'lunch',
        guest_type: 'external',
        quantity: 2,
        amount_ore: 12380,
        period_month: '2026-09-01',
        name: 'Kantinen',
        code: 'HUB2',
      },
    ]);
  });

  it('dagstal og kvarterer gemmes; tomme celler er 0 og gemmes ikke', async () => {
    await importFile(await buildExportFile());
    const daily = await query(`SELECT sales_date, plu_code, quantity FROM historical_daily_sales ORDER BY sales_date, plu_code`);
    expect(daily.rows).toEqual([
      { sales_date: '2026-09-01', plu_code: '378', quantity: 6 },
      { sales_date: '2026-09-01', plu_code: '381', quantity: 2 },
      { sales_date: '2026-09-02', plu_code: '378', quantity: 4 },
      { sales_date: '2026-09-02', plu_code: '379', quantity: 3 },
    ]);
    const q = await query(
      `SELECT to_char(quarter_start_local, 'HH24:MI') AS q, transactions FROM historical_quarter_activity WHERE transactions > 0 ORDER BY 1`,
    );
    expect(q.rows).toEqual([
      { q: '11:00', transactions: 4 },
      { q: '11:15', transactions: 5 },
      { q: '11:30', transactions: 9 },
      { q: '12:00', transactions: 1 },
    ]);
    expect((await query(`SELECT count(*) AS n FROM historical_quarter_activity`)).rows[0].n).toBe(96);
  });

  it('samme fil to gange giver ingen dubletter', async () => {
    const file = await buildExportFile();
    await importFile(file);
    const again = await importFile(file);
    expect(again.status).toBe('already_imported');
    expect((await query(`SELECT count(*) AS n FROM historical_sales`)).rows[0].n).toBe(3);
    expect((await query(`SELECT count(*) AS n FROM import_runs`)).rows[0].n).toBe(1);
  });

  it('et ukendt salgssted i filnavnet afvises uden ændringer', async () => {
    const file = await buildExportFile({ fileName: 'HUB9 Ukendt 2026-09-01 - 2026-09-30.xlsx' });
    await expect(importFile(file)).rejects.toThrow(/salgssted/i);
    expect((await query(`SELECT count(*) AS n FROM import_runs`)).rows[0].n).toBe(0);
  });

  it('importen ændrer ikke appens betalinger', async () => {
    await query(
      `INSERT INTO payments (user_id, outlet_id, purpose, guest_type, method, amount_ore, gateway, status, confirmed_at)
       VALUES ($1, $2, 'lunch', 'external', 'card', 6190, 'fake', 'confirmed', now())`,
      [ctx.data.userIds['gaest.ekstern@madkastellet.test'], ctx.data.outletIds['HUB2/Kantinen']],
    );
    const before = (await query(`SELECT * FROM payments`)).rows;
    await importFile(await buildExportFile());
    expect((await query(`SELECT * FROM payments`)).rows).toEqual(before);
    const sources = (await query(`SELECT source, count(*) AS n FROM reporting.v_sales GROUP BY source ORDER BY source`)).rows;
    expect(sources).toEqual([
      { source: 'App', n: 1 },
      { source: 'Historisk import', n: 3 },
    ]);
  });

  it('manglende gæstetype og betalingsmetode vises som "Ukendt" i viewet', async () => {
    await importFile(await buildExportFile());
    const { rows } = await query(`SELECT guest_type, payment_method FROM reporting.v_sales WHERE sales_type = 'other'`);
    expect(rows).toEqual([{ guest_type: 'Ukendt', payment_method: 'Ukendt' }]);
  });

  const realDir = '/data/kassedata';
  const realFiles = fs.existsSync(realDir)
    ? fs
        .readdirSync(realDir)
        .filter((f) => f.endsWith('.xlsx'))
        .map((f) => path.join(realDir, f))
    : [];

  it.skipIf(realFiles.length < 10)(
    'afstemning mod de rigtige filer: september 25.458 frokoster og 81.367.550 øre',
    async () => {
      const results = await importFiles(realFiles);
      expect(results.filter((r) => r.status === 'imported')).toHaveLength(10);
      const { rows } = await query(
        `SELECT sum(quantity) AS qty, sum(amount_ore) AS ore FROM reporting.v_sales
       WHERE source = 'Historisk import' AND sales_type = 'lunch' AND period_month = '2026-09-01'`,
      );
      expect(rows[0]).toEqual({ qty: 25458, ore: 81367550 });
      const oct = await query(
        `SELECT sum(quantity) AS qty FROM reporting.v_sales WHERE source = 'Historisk import' AND sales_type = 'lunch' AND period_month = '2026-10-01'`,
      );
      expect(oct.rows[0].qty).toBe(23558);
      const quarters = await query(
        `SELECT hub, count(DISTINCT quarter_start_local) AS n FROM reporting.v_quarter_activity WHERE period_month = '2026-09-01' GROUP BY hub ORDER BY hub`,
      );
      expect(quarters.rows).toEqual([
        { hub: 'HUB1', n: 12 },
        { hub: 'HUB2', n: 12 },
        { hub: 'HUB3', n: 12 },
      ]);
    },
    120000,
  );
});
