// T056 (fase 1) og T061 (fase 2): reporting-skemaet til Tableau (FR-024, FR-027–FR-029, SC-006, C5, C6).
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { createTestContext } from '../helpers.js';
import { buildExportFile } from '../fixtures/kassedata.js';
import { importFile } from '../../src/modules/import/import.service.js';
import { db, query } from '../../src/db/index.js';
import { USERS } from '../helpers.js';
import { freezeTime, placeOrder } from './takeaway-helpers.js';
import { buyLunch } from './lunch-helpers.js';
import { vi } from 'vitest';

const ctx = createTestContext();
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

async function confirmedLunch(outletKey, method = 'mobilepay', at = '2026-12-08T10:31:00Z') {
  await query(
    `INSERT INTO payments (user_id, outlet_id, purpose, guest_type, method, method_simulated, amount_ore, gateway, status, created_at, confirmed_at)
     VALUES ($1, $2, 'lunch', 'external', $3, $3 <> 'card', 6190, 'fake', 'confirmed', $4, $4)`,
    [ctx.data.userIds['mette@klp.test'], ctx.data.outletIds[outletKey], method, at],
  );
}

async function asTableau(sql) {
  const client = await db().connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE tableau_reader');
    return await client.query(sql);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

describe('reporting-skemaet', () => {
  it('v_sales har appens betalte takeaway med antal retter, beløb og afhentnings-HUB (T061)', async () => {
    freezeTime();
    try {
      await placeOrder(ctx, USERS.mette, {
        body: { lines: [{ productId: ctx.data.takeawayProductIds['Dagens varme ret'], quantity: 3 }] },
      });
      await placeOrder(ctx, USERS.mette, { outcome: 'declined' });
    } finally {
      vi.useRealTimers();
    }
    const { rows } = await query(`SELECT * FROM reporting.v_sales WHERE source = 'App' AND sales_type = 'takeaway'`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      is_test: true,
      test_payment: 'Ja',
      hub: 'HUB2',
      outlet: 'Kantinen',
      pickup_hub: 'HUB2',
      guest_type: 'internal',
      payment_method: 'card',
      quantity: 3,
      amount_ore: 12000,
    });
  });

  it('v_sales har bestillingstid, afhentningstid og status, så Ikke afhentet kan skelnes fra Udleveret (fase 2 T071)', async () => {
    freezeTime();
    let a, b;
    try {
      a = await placeOrder(ctx, USERS.mette);
      b = await placeOrder(ctx, USERS.mette);
    } finally {
      vi.useRealTimers();
    }
    await query(`UPDATE takeaway_orders SET status = 'handed_out', handed_out_at = now() WHERE id = $1`, [a.order.id]);
    await query(`UPDATE takeaway_orders SET status = 'not_collected', closed_at = now() WHERE id = $1`, [b.order.id]);
    const { rows } = await query(
      `SELECT status, status_label, ordered_at_local IS NOT NULL AS has_ordered, to_char(pickup_at_local, 'YYYY-MM-DD HH24:MI') AS pickup
       FROM reporting.v_sales WHERE source = 'App' AND sales_type = 'takeaway' ORDER BY status`,
    );
    expect(rows).toEqual([
      { status: 'handed_out', status_label: 'Udleveret', has_ordered: true, pickup: '2026-12-14 15:30' },
      { status: 'not_collected', status_label: 'Ikke afhentet', has_ordered: true, pickup: '2026-12-14 15:30' },
    ]);
  });

  it('v_sales giver frokost status Betalt og historiske data status Ukendt (fase 2 T071)', async () => {
    await confirmedLunch('HUB1/Kantinen');
    await importFile(await buildExportFile());
    const { rows } = await query(
      `SELECT DISTINCT source, sales_type, status_label, pickup_at_local IS NULL AS no_pickup FROM reporting.v_sales
       WHERE sales_type = 'lunch' ORDER BY source`,
    );
    expect(rows).toEqual([
      { source: 'App', sales_type: 'lunch', status_label: 'Betalt', no_pickup: true },
      { source: 'Historisk import', sales_type: 'lunch', status_label: 'Ukendt', no_pickup: true },
    ]);
  });

  it('v_takeaway_lines har én række pr. ret, der summerer til bestillingens beløb, og kun betalte bestillinger (fase 2 T071)', async () => {
    freezeTime();
    let paid;
    try {
      paid = await placeOrder(ctx, USERS.mette, {
        body: {
          lines: [
            { productId: ctx.data.takeawayProductIds['Dagens varme ret'], quantity: 2 },
            { productId: ctx.data.takeawayProductIds['Sprout'], quantity: 1 },
          ],
        },
      });
      await placeOrder(ctx, USERS.mette, { outcome: 'declined' });
    } finally {
      vi.useRealTimers();
    }
    const { rows } = await asTableau(
      `SELECT order_id, order_number, hub, outlet, guest_type, product, quantity, line_total_ore, status_label, source, test_payment
       FROM reporting.v_takeaway_lines ORDER BY product`,
    );
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.order_id === paid.order.id)).toBe(true);
    expect(rows[0]).toMatchObject({ hub: 'HUB2', outlet: 'Kantinen', guest_type: 'internal', product: 'Dagens varme ret', quantity: 2 });
    expect(rows[0]).toMatchObject({ order_number: paid.order.orderNumber, status_label: 'Betalt', source: 'App', test_payment: 'Ja' });
    expect(rows.reduce((s, r) => s + r.line_total_ore, 0)).toBe(paid.verified.body.totalOre);
  });

  it('v_sales har appens betalinger med Kilde = App, Testbetaling = Ja og alle felter', async () => {
    await confirmedLunch('HUB1/Kayīs');
    const { rows } = await query(`SELECT * FROM reporting.v_sales WHERE source = 'App'`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      source: 'App',
      is_test: true,
      test_payment: 'Ja',
      sales_type: 'lunch',
      hub: 'HUB1',
      outlet: 'Kayīs',
      guest_type: 'external',
      payment_method: 'mobilepay',
      quantity: 1,
      amount_ore: 6190,
      sales_date: '2026-12-08',
      period_month: '2026-12-01',
    });
    // Tidspunktet vises i dansk tid (C5): 10.31 UTC = 11.31 dansk vintertid
    expect(rows[0].occurred_at_local.toISOString?.() ?? String(rows[0].occurred_at_local)).toMatch(/11:31/);
  });

  it('en frokost med gæster deles i medarbejderens frokost og gæsternes frokoster (feedback 11/12)', async () => {
    await buyLunch(ctx, USERS.mette, { body: { guestCount: 2 } });
    const { rows } = await asTableau(
      `SELECT guest_type, quantity, amount_ore FROM reporting.v_sales WHERE source = 'App' ORDER BY guest_type DESC`,
    );
    expect(rows).toEqual([
      { guest_type: 'internal', quantity: 1, amount_ore: 3095 },
      { guest_type: 'external', quantity: 2, amount_ore: 2 * 6095 },
    ]);
    const daily = await asTableau(`SELECT quantity FROM reporting.v_daily_sales WHERE source = 'App'`);
    expect(daily.rows).toEqual([{ quantity: 3 }]);
  });

  it('afventende og fejlede betalinger kommer ikke med', async () => {
    await query(
      `INSERT INTO payments (user_id, outlet_id, purpose, guest_type, method, amount_ore, gateway)
       VALUES ($1, $2, 'lunch', 'external', 'card', 6190, 'fake')`,
      [ctx.data.userIds['mette@klp.test'], ctx.data.outletIds['HUB2/Kantinen']],
    );
    expect((await query(`SELECT count(*) AS n FROM reporting.v_sales WHERE source = 'App'`)).rows[0].n).toBe(0);
  });

  it('v_daily_sales har betalte frokoster pr. HUB, salgssted og dag fra begge kilder', async () => {
    await confirmedLunch('HUB2/Kantinen');
    await confirmedLunch('HUB2/Kantinen');
    await importFile(await buildExportFile());
    const { rows } = await query(
      `SELECT source, hub, outlet, sales_date, quantity FROM reporting.v_daily_sales ORDER BY source, sales_date`,
    );
    expect(rows).toEqual([
      { source: 'App', hub: 'HUB2', outlet: 'Kantinen', sales_date: '2026-12-08', quantity: 2 },
      { source: 'Historisk import', hub: 'HUB2', outlet: 'Kantinen', sales_date: '2026-09-01', quantity: 8 },
      { source: 'Historisk import', hub: 'HUB2', outlet: 'Kantinen', sales_date: '2026-09-02', quantity: 4 },
    ]);
  });

  it('v_quarter_activity har 12 kvarterer fra 11.00 til 13.45', async () => {
    await importFile(await buildExportFile());
    const { rows } = await query(`SELECT quarter_label FROM reporting.v_quarter_activity ORDER BY quarter_start_local`);
    expect(rows.map((r) => r.quarter_label)).toEqual([
      '11:00',
      '11:15',
      '11:30',
      '11:45',
      '12:00',
      '12:15',
      '12:30',
      '12:45',
      '13:00',
      '13:15',
      '13:30',
      '13:45',
    ]);
  });

  it('v_outlets viser, at HUB1 har tre salgssteder', async () => {
    const { rows } = await query(`SELECT DISTINCT hub, outlets_in_hub FROM reporting.v_outlets ORDER BY hub`);
    expect(rows).toEqual([
      { hub: 'HUB1', outlets_in_hub: 3 },
      { hub: 'HUB2', outlets_in_hub: 1 },
      { hub: 'HUB3', outlets_in_hub: 1 },
    ]);
  });

  it('tableau_reader kan læse reporting', async () => {
    await confirmedLunch('HUB3/Kantinen');
    const { rows } = await asTableau(`SELECT count(*) AS n FROM reporting.v_sales`);
    expect(rows[0].n).toBe(1);
  });

  it('tableau_reader kan hverken skrive eller læse public', async () => {
    await expect(asTableau(`SELECT * FROM public.payments`)).rejects.toMatchObject({ code: '42501' });
    const priv = await query(
      `SELECT bool_or(has_table_privilege('tableau_reader', c.oid, p)) AS any_write
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace,
            unnest(ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) AS p
       WHERE n.nspname = 'reporting'`,
    );
    expect(priv.rows[0].any_write).toBe(false);
    await expect(asTableau(`UPDATE public.payments SET amount_ore = 1`)).rejects.toMatchObject({ code: '42501' });
    await expect(asTableau(`CREATE TABLE reporting.x (id int)`)).rejects.toMatchObject({ code: '42501' });
  });
});
