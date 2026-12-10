// Fase 2 T060: Import af takeaway fra kassedataene uden dobbelttælling (FR-031, SC-007, C5, C6).
import { existsSync, readdirSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { XlsxExportAdapter } from '../../src/adapters/pos/XlsxExportAdapter.js';
import { createImportService } from '../../src/modules/import/import.service.js';
import { TAKEAWAY_EXPECTED, buildTakeawayWorkbook } from '../fixtures/build-fixtures.js';
import { createPaidOrder, newGuest, setupTakeawayTest } from '../helpers/takeaway.js';

const REAL_DIR = '/data/kassedata';
const realFiles = existsSync(REAL_DIR)
  ? readdirSync(REAL_DIR).filter((f) => f.toLowerCase().endsWith('.xlsx'))
  : [];

let ctx;
let t;
let importer;
const results = {};
let before;

async function appChecksum() {
  const { rows } = await t.db.query(`
    SELECT md5(
      coalesce((SELECT string_agg(p::text, '|' ORDER BY p.id) FROM payments p), '') ||
      coalesce((SELECT string_agg(o::text, '|' ORDER BY o.id) FROM takeaway_orders o), '') ||
      coalesce((SELECT string_agg(l::text, '|' ORDER BY l.id) FROM takeaway_order_lines l), '')
    ) AS sum`);
  return rows[0].sum;
}

beforeAll(async () => {
  ctx = await setupTakeawayTest();
  t = ctx.t;
  importer = createImportService({ db: t.db, adapter: new XlsxExportAdapter() });
  await createPaidOrder(ctx, (await newGuest(t)).auth);
  before = await appChecksum();
  results.inTotal = await importer.importBuffer(
    await buildTakeawayWorkbook({ inTotal: true }),
    'HUB2 Kantinen 2026-10-01 - 2026-10-31.xlsx',
  );
  results.onlySheets = await importer.importBuffer(
    await buildTakeawayWorkbook({ inTotal: false }),
    // Samme måned som den anden fil, men et andet salgssted (én fil pr. salgssted og måned).
    'HUB3 Kantinen 2026-10-01 - 2026-10-31.xlsx',
  );
});

afterAll(async () => {
  await t?.close();
});

const monthly = async (posName) =>
  (
    await t.db.query(
      `SELECT h.plu_code, h.quantity, h.amount_ore::int AS amount_ore
         FROM historical_monthly_sales h JOIN import_runs ir ON ir.id = h.import_run_id
          JOIN sales_points sp ON sp.id = ir.sales_point_id
        WHERE sp.pos_name = $1 ORDER BY h.plu_code`,
      [posName],
    )
  ).rows;

describe('takeaway i kassedataene', () => {
  it('begge filer importeres, og resultatlinjen viser takeaway og afstemningen', () => {
    for (const r of [results.inTotal, results.onlySheets]) {
      expect(r.status).toBe('imported');
      expect(r.line).toMatch(/takeaway 75 stk\..*2\.850,00 kr\..*varegruppe.*stemmer/i);
    }
  });

  it.each([
    ['takeaway står også i PLU rapport Total', 'HUB2 Kantinen'],
    ['takeaway står kun i takeaway-arkene', 'HUB3 Kantinen'],
  ])('%s → de forventede summer uden dobbelttælling', async (_l, posName) => {
    const rows = await monthly(posName);
    for (const i of TAKEAWAY_EXPECTED.items) {
      expect(rows.filter((r) => r.plu_code === i.plu)).toEqual([
        { plu_code: i.plu, quantity: i.quantity, amount_ore: i.amountOre },
      ]);
    }
    const takeaway = rows.filter((r) => r.plu_code.startsWith('5'));
    expect(takeaway.reduce((s, r) => s + r.amount_ore, 0)).toBe(TAKEAWAY_EXPECTED.amountOre);
  });

  it('takeaway-PLU’erne er sales_type = takeaway med pickup_hub_id sat eller NULL', async () => {
    const { rows } = await t.db.query(
      `SELECT pi.plu_code, pi.sales_type, h.code AS pickup_hub
         FROM pos_items pi LEFT JOIN hubs h ON h.id = pi.pickup_hub_id
        WHERE pi.plu_code LIKE '5%' ORDER BY pi.plu_code`,
    );
    expect(rows).toEqual([
      { plu_code: '5101', sales_type: 'takeaway', pickup_hub: 'HUB1' },
      { plu_code: '5302', sales_type: 'takeaway', pickup_hub: 'HUB3' },
      { plu_code: '5401', sales_type: 'takeaway', pickup_hub: null },
      { plu_code: '5404', sales_type: 'takeaway', pickup_hub: null },
    ]);
  });

  it('frokostsummerne er uændrede, og ingen takeaway-række tælles som frokost', async () => {
    const { rows } = await t.db.query(`
      SELECT sum(h.quantity)::int AS q FROM historical_monthly_sales h
        JOIN pos_items pi ON pi.plu_code = h.plu_code WHERE pi.sales_type = 'lunch'`);
    expect(rows[0].q).toBe(2 * 150);
    const lunchPlus = await t.db.query(
      `SELECT DISTINCT plu_code FROM pos_items WHERE sales_type = 'lunch' ORDER BY plu_code`,
    );
    expect(lunchPlus.rows.map((r) => r.plu_code)).toEqual(['378', '381']);
  });

  it('appens tabeller er uændrede', async () => {
    expect(await appChecksum()).toBe(before);
  });
});

describe('de rigtige kassefiler (SC-007)', () => {
  it.skipIf(realFiles.length === 0)(
    'takeaway i september afstemmes til 1.128 stk. og 4.510.000 øre',
    async () => {
      await t.db.query(`
        DELETE FROM historical_quarter_activity; DELETE FROM historical_daily_sales;
        DELETE FROM historical_monthly_sales; DELETE FROM import_runs;`);
      for (const r of await importer.importPath(REAL_DIR)) console.log(r.line);
      const { rows } = await t.db.query(`
        SELECT sum(h.quantity)::int AS q, sum(h.amount_ore)::bigint AS a
          FROM historical_monthly_sales h
          JOIN import_runs ir ON ir.id = h.import_run_id
          JOIN pos_items pi ON pi.plu_code = h.plu_code
         WHERE ir.period_month = '2026-09-01' AND pi.sales_type = 'takeaway'`);
      expect(rows[0].q).toBe(1128);
      expect(Number(rows[0].a)).toBe(4_510_000);
    },
    120_000,
  );

  if (realFiles.length === 0) {
    it('springes over: de rigtige kassefiler ligger ikke i /data/kassedata', () => {
      console.log('Afstemningen af takeaway springes over: ingen .xlsx i /data/kassedata (T065).');
    });
  }
});
