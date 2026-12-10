// T084: Import af kassedata (FR-031, FR-031a, SC-008, C5, C11).
import { existsSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { XlsxExportAdapter } from '../../src/adapters/pos/XlsxExportAdapter.js';
import { createImportService } from '../../src/modules/import/import.service.js';
import {
  EXPECTED,
  FIXTURE_DIR,
  INVALID_VALUE_FILE,
  MISSING_SHEET_FILE,
  UNKNOWN_SALES_POINT_FILE,
  VALID_FILE,
  buildFixtures,
  buildWorkbook,
} from '../fixtures/build-fixtures.js';
import { buyLunch, newGuest, setupLunchTest } from '../helpers/lunch.js';

const REAL_DIR = '/data/kassedata';
const realFiles = existsSync(REAL_DIR)
  ? readdirSync(REAL_DIR).filter((f) => f.toLowerCase().endsWith('.xlsx'))
  : [];

let ctx;
let t;
let importer;

beforeAll(async () => {
  if (!existsSync(join(FIXTURE_DIR, VALID_FILE))) await buildFixtures();
  ctx = await setupLunchTest();
  t = ctx.t;
  importer = createImportService({ db: t.db, adapter: new XlsxExportAdapter() });
  // Lidt appdata, som importen ikke må røre.
  const { auth } = await newGuest(t);
  const started = await buyLunch(ctx, auth);
  t.fake.setScenario(started.paymentId, 'charged');
  await t.services.payments.verify(started.paymentId, 'return');
});

afterAll(async () => {
  await t?.close();
});

const fixture = (name) => readFile(join(FIXTURE_DIR, name));

/** En checksum af appens tabeller (importen må aldrig skrive i dem). */
async function appChecksum() {
  const { rows } = await t.db.query(`
    SELECT md5(
      coalesce((SELECT string_agg(p::text, '|' ORDER BY p.id) FROM payments p), '') ||
      coalesce((SELECT string_agg(c::text, '|' ORDER BY c.payment_id) FROM payment_confirmations c), '') ||
      coalesce((SELECT string_agg(l::text, '|' ORDER BY l.id) FROM lunch_purchases l), '')
    ) AS sum`);
  return rows[0].sum;
}

async function counts() {
  const { rows } = await t.db.query(`
    SELECT (SELECT count(*)::int FROM import_runs) AS runs,
           (SELECT count(*)::int FROM historical_monthly_sales) AS monthly,
           (SELECT count(*)::int FROM historical_daily_sales) AS daily,
           (SELECT count(*)::int FROM historical_quarter_activity) AS quarters`);
  return rows[0];
}

describe('import af en gyldig fil', () => {
  let before;
  let result;

  beforeAll(async () => {
    before = await appChecksum();
    result = await importer.importBuffer(await fixture(VALID_FILE), VALID_FILE);
  });

  it('giver "Importeret" og én import_run for HUB2 Kantinen, september 2026', async () => {
    expect(result.status).toBe('imported');
    expect(result.line).toMatch(/^HUB2 Kantinen 2026-09-01 - 2026-09-30\.xlsx: Importeret/);
    const { rows } = await t.db.query(
      `SELECT ir.period_month::text AS month, sp.pos_name, ir.monthly_rows, ir.daily_rows, ir.quarter_rows
         FROM import_runs ir JOIN sales_points sp ON sp.id = ir.sales_point_id`,
    );
    expect(rows).toEqual([
      {
        month: '2026-09-01',
        pos_name: 'HUB2 Kantinen',
        monthly_rows: 3,
        daily_rows: EXPECTED.dailyRows,
        quarter_rows: EXPECTED.quarters.length,
      },
    ]);
  });

  it('månedstallene har de forventede summer i øre', async () => {
    const { rows } = await t.db.query(
      `SELECT plu_code, quantity, amount_ore::int AS amount_ore, source FROM historical_monthly_sales`,
    );
    for (const [plu, exp] of Object.entries(EXPECTED.monthly)) {
      expect(rows.find((r) => r.plu_code === plu)).toMatchObject({
        quantity: exp.quantity,
        amount_ore: exp.amountOre,
        source: 'historical_import',
      });
    }
    expect(rows).toHaveLength(3);
  });

  it('dagstallene summerer til månedens antal pr. PLU og ligger i september', async () => {
    const { rows } = await t.db.query(
      `SELECT plu_code, sum(quantity)::int AS q, min(sales_date)::text AS first, max(sales_date)::text AS last
         FROM historical_daily_sales GROUP BY plu_code`,
    );
    for (const [plu, q] of Object.entries(EXPECTED.daily)) {
      expect(rows.find((r) => r.plu_code === plu).q).toBe(q);
    }
    for (const r of rows) {
      expect(r.first >= '2026-09-01' && r.last <= '2026-09-30').toBe(true);
    }
  });

  it('kvartererne gemmes som dansk klokkeslæt', async () => {
    const { rows } = await t.db.query(
      `SELECT to_char(quarter_start_local, 'HH24:MI') AS q, transactions
         FROM historical_quarter_activity ORDER BY quarter_start_local`,
    );
    expect(rows.map((r) => [r.q, r.transactions])).toEqual(EXPECTED.quarters);
  });

  it('en ukendt PLU gemmes som other i pos_items; 378 og 381 er frokost', async () => {
    const { rows } = await t.db.query(
      `SELECT plu_code, sales_type, guest_type, item_name FROM pos_items ORDER BY plu_code`,
    );
    expect(rows.find((r) => r.plu_code === '9001')).toMatchObject({
      sales_type: 'other',
      guest_type: null,
      item_name: 'Kaffe',
    });
    expect(rows.find((r) => r.plu_code === '378')).toMatchObject({
      sales_type: 'lunch',
      guest_type: 'internal',
    });
    expect(rows.find((r) => r.plu_code === '381')).toMatchObject({
      sales_type: 'lunch',
      guest_type: 'external',
    });
  });

  it('samme fil igen → "Allerede importeret" og 0 nye rækker', async () => {
    const c1 = await counts();
    const again = await importer.importBuffer(await fixture(VALID_FILE), VALID_FILE);
    expect(again.status).toBe('duplicate');
    expect(again.line).toMatch(/Allerede importeret/);
    expect(await counts()).toEqual(c1);
  });

  it('samme salgssted og måned med et andet indhold → afvist', async () => {
    const c1 = await counts();
    const changed = await buildWorkbook({ amountDelta: 10 });
    const res = await importer.importBuffer(changed, VALID_FILE);
    expect(res.status).toBe('rejected');
    expect(res.line).toMatch(/Afvist: .*(allerede|anden fil)/i);
    expect(await counts()).toEqual(c1);
  });

  it('importen ændrer ikke appens tabeller', async () => {
    expect(await appChecksum()).toBe(before);
  });
});

describe('ugyldige filer afvises helt med en dansk årsag', () => {
  it.each([
    [MISSING_SHEET_FILE, /Afvist: .*ark.*Time rapport/i],
    [UNKNOWN_SALES_POINT_FILE, /Afvist: .*salgssted.*HUB9 Ukendt/i],
    [INVALID_VALUE_FILE, /Afvist: .*(ugyldig|Antal).*/i],
  ])('%s', async (name, reason) => {
    const c1 = await counts();
    const res = await importer.importBuffer(await fixture(name), name);
    expect(res.status).toBe('rejected');
    expect(res.line).toMatch(reason);
    expect(await counts()).toEqual(c1);
  });

  it('et filnavn uden salgssted og periode afvises', async () => {
    const res = await importer.importBuffer(await buildWorkbook(), 'kassedata.xlsx');
    expect(res.status).toBe('rejected');
    expect(res.line).toMatch(/Afvist: .*filnavn/i);
  });

  it('en periode, der ikke er en hel måned, afvises', async () => {
    const res = await importer.importBuffer(
      await buildWorkbook(),
      'HUB2 Kantinen 2026-09-01 - 2026-09-15.xlsx',
    );
    expect(res.status).toBe('rejected');
  });

  it('en fil, der ikke er Excel, afvises', async () => {
    const res = await importer.importBuffer(Buffer.from('ikke excel'), VALID_FILE);
    expect(res.status).toBe('rejected');
  });
});

describe('importPath', () => {
  it('importerer alle .xlsx i en mappe og giver én linje pr. fil', async () => {
    const results = await importer.importPath(FIXTURE_DIR);
    expect(results.map((r) => r.fileName).sort()).toEqual(
      [VALID_FILE, MISSING_SHEET_FILE, UNKNOWN_SALES_POINT_FILE, INVALID_VALUE_FILE].sort(),
    );
    expect(results.find((r) => r.fileName === VALID_FILE).status).toBe('duplicate');
  });
});

describe('de rigtige kassefiler (SC-008)', () => {
  it.skipIf(realFiles.length === 0)(
    'september afstemmes til 25.458 frokoster og 81.367.550 øre',
    async () => {
      // Testfilen for HUB2 Kantinen i september ville ellers spærre for den rigtige fil.
      await t.db.query(`
        DELETE FROM historical_quarter_activity; DELETE FROM historical_daily_sales;
        DELETE FROM historical_monthly_sales; DELETE FROM import_runs;`);
      const results = await importer.importPath(REAL_DIR);
      for (const r of results) console.log(r.line);
      const { rows } = await t.db.query(`
        SELECT sum(h.quantity)::int AS quantity, sum(h.amount_ore)::bigint AS amount
          FROM historical_monthly_sales h
          JOIN import_runs ir ON ir.id = h.import_run_id
         WHERE ir.period_month = '2026-09-01' AND h.plu_code IN ('378', '381')`);
      expect(rows[0].quantity).toBe(25_458);
      expect(Number(rows[0].amount)).toBe(81_367_550);
    },
    120_000,
  );

  if (realFiles.length === 0) {
    it('springes over: de rigtige kassefiler ligger ikke i /data/kassedata', () => {
      console.log('Afstemningen af september springes over: ingen .xlsx i /data/kassedata (T091).');
    });
  }
});
