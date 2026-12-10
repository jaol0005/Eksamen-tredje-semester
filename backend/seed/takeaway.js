// Seed for takeaway (fase 2 T011; data-model.md "Seed"; FR-005, FR-009, FR-025, C10).
// Idempotente upserts: kan køres igen uden dubletter og overskriver ikke admins ændringer i
// opsætningen, retterne eller priserne.

const HUBS = ['HUB1', 'HUB2', 'HUB3'];

export const TAKEAWAY_PRODUCTS = [
  ...HUBS.flatMap((hub) => [
    {
      name: `Dagens varme ret ${hub}`,
      description: `Dagens varme ret fra køkkenet i ${hub}`,
      hub,
    },
    {
      name: `Dagens vegetarret ${hub}`,
      description: `Dagens vegetariske ret fra køkkenet i ${hub}`,
      hub,
    },
  ]),
  { name: 'Globetrotter', description: 'Ugens ret med inspiration fra verdens køkkener' },
  { name: 'Sprout', description: 'Grøn bowl med grøntsager, korn og dressing' },
  { name: 'Homebound', description: 'Klassisk dansk hverdagsmad' },
  { name: 'Dagens kage', description: 'Dagens kage fra bageren' },
];

export const TAKEAWAY_PRICE_ORE = 4000;
export const TAKEAWAY_PRICE_VALID_FROM = '2026-01-01T00:00:00+01:00';

export const TAKEAWAY_SETTINGS = {
  enabled: true,
  windowStart: '15:00',
  windowEnd: '17:00',
  slotMinutes: 15,
  orderCutoff: '14:00',
  horizonDays: 5,
  weekdays: [1, 2, 3, 4, 5],
};

/**
 * @param {{ query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }> }} db
 * @param {{ settings?: Partial<typeof TAKEAWAY_SETTINGS> }} [options]
 * @returns {Promise<{ productIds: Record<string, string>, salesPointIds: Record<string, string> }>}
 */
export async function seedTakeaway(db, options = {}) {
  const settings = { ...TAKEAWAY_SETTINGS, ...options.settings };
  const productIds = {};
  for (const p of TAKEAWAY_PRODUCTS) {
    let { rows } = await db.query(`SELECT id FROM products WHERE kind = 'takeaway' AND name = $1`, [
      p.name,
    ]);
    if (rows.length === 0) {
      ({ rows } = await db.query(
        `INSERT INTO products (kind, name, description) VALUES ('takeaway', $1, $2) RETURNING id`,
        [p.name, p.description],
      ));
    }
    productIds[p.name] = rows[0].id;
    for (const guestType of ['internal', 'external']) {
      await db.query(
        `INSERT INTO prices (product_id, guest_type, amount_ore, valid_from)
         SELECT $1, $2, $3, $4
          WHERE NOT EXISTS (SELECT 1 FROM prices WHERE product_id = $1 AND guest_type = $2)`,
        [rows[0].id, guestType, TAKEAWAY_PRICE_ORE, TAKEAWAY_PRICE_VALID_FROM],
      );
    }
  }

  const salesPointIds = {};
  for (const hub of HUBS) {
    const { rows } = await db.query(`SELECT id FROM sales_points WHERE pos_name = $1`, [
      `${hub} Kantinen`,
    ]);
    if (!rows[0]) continue;
    const spId = rows[0].id;
    salesPointIds[hub] = spId;
    const { rowCount } = await db.query(
      `INSERT INTO takeaway_pickup_settings
         (sales_point_id, enabled, window_start, window_end, slot_minutes, order_cutoff, horizon_days)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (sales_point_id) DO NOTHING`,
      [
        spId,
        settings.enabled,
        settings.windowStart,
        settings.windowEnd,
        settings.slotMinutes,
        settings.orderCutoff,
        settings.horizonDays,
      ],
    );
    if (rowCount === 0) continue; // opsætningen findes allerede; admins ændringer bevares
    for (const day of settings.weekdays) {
      await db.query(
        `INSERT INTO takeaway_pickup_weekdays (sales_point_id, iso_weekday) VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [spId, day],
      );
    }
    const offered = TAKEAWAY_PRODUCTS.filter((p) => !p.hub || p.hub === hub);
    for (const p of offered) {
      await db.query(
        `INSERT INTO takeaway_offerings (sales_point_id, product_id) VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [spId, productIds[p.name]],
      );
    }
  }
  return { productIds, salesPointIds };
}
