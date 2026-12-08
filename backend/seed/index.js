// Testdata ved opstart (C10): HUB1–3, de fem salgssteder, lejere med maildomæner, produkter med
// priser og testbrugere for hver rolle og gæstetype. Kan køres flere gange uden dubletter.
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import pg from 'pg';

export const TEST_PASSWORD = 'Madkastellet2026!';

export const HUBS = [
  { code: 'HUB1', name: 'HUB1', outlets: ['Kantinen', 'Kayīs', 'Madboderne'] },
  { code: 'HUB2', name: 'HUB2', outlets: ['Kantinen'] },
  { code: 'HUB3', name: 'HUB3', outlets: ['Kantinen'] },
];

// Eksempler på lejere; de rigtige domæner vedligeholdes af admin (FR-003, FR-022).
export const LESSEES = [
  { name: 'KLP Ejendomme', domains: ['klp.test'] },
  { name: 'Ørestad Rådgivning', domains: ['oerestad-raadgivning.test'] },
];

// Prisoversigt.xlsx: frokost intern 30,95 kr., ekstern 61,90 kr.
export const LUNCH = { name: 'Frokost', description: 'Dagens frokostbuffet', internalOre: 3095, externalOre: 6190 };

// Takeaway-retter fra kassedataene (spec2 KD-TA); 40 kr. for alle retter og gæstetyper.
export const TAKEAWAY_PRODUCTS = [
  { name: 'Dagens varme ret', description: 'Aftensmad fra dagens køkken' },
  { name: 'Dagens vegetarret', description: 'Vegetarisk aftensmad' },
  { name: 'Globetrotter', description: 'Specialitet med smage fra hele verden' },
  { name: 'Sprout', description: 'Grøn specialitet' },
  { name: 'Homebound', description: 'Klassisk husmandskost' },
  { name: 'Dagens kage', description: 'Dagens kage' },
];
export const TAKEAWAY_PRICE_ORE = 4000;

export const TEST_USERS = [
  { email: 'gaest.ekstern@madkastellet.test', name: 'Eva Ekstern', role: 'guest', hub: 'HUB1' },
  { email: 'gaest.intern@klp.test', name: 'Ivan Intern', role: 'guest', hub: 'HUB2', confirmedInternal: true },
  { email: 'gaest.angivet@madkastellet.test', name: 'Anna Angivet', role: 'guest', hub: 'HUB3', declaredInternal: true },
  { email: 'personale.hub1@madkastellet.test', name: 'Per Personale HUB1', role: 'staff', hub: 'HUB1', staffOutlets: ['HUB1/Kantinen'] },
  { email: 'personale.hub2@madkastellet.test', name: 'Pia Personale HUB2', role: 'staff', hub: 'HUB2', staffOutlets: ['HUB2/Kantinen'] },
  { email: 'personale.hub3@madkastellet.test', name: 'Poul Personale HUB3', role: 'staff', hub: 'HUB3', staffOutlets: ['HUB3/Kantinen'] },
  { email: 'admin@madkastellet.test', name: 'Ada Admin', role: 'admin', hub: 'HUB1' },
];

async function tableExists(client, name) {
  const { rows } = await client.query(`SELECT to_regclass($1) AS t`, [`public.${name}`]);
  return rows[0].t !== null;
}

async function ensureProductWithPrices(client, { kind, name, description, internalOre, externalOre }) {
  let { rows } = await client.query(`SELECT id FROM products WHERE kind = $1 AND name = $2`, [kind, name]);
  if (!rows[0]) {
    ({ rows } = await client.query(`INSERT INTO products (kind, name, description) VALUES ($1, $2, $3) RETURNING id`, [
      kind,
      name,
      description,
    ]));
  }
  const productId = rows[0].id;
  for (const [guestType, amount] of [
    ['internal', internalOre],
    ['external', externalOre],
  ]) {
    await client.query(
      `INSERT INTO prices (product_id, guest_type, amount_ore, valid_from)
       SELECT $1, $2, $3, '2026-01-01T00:00:00Z'
       WHERE NOT EXISTS (SELECT 1 FROM prices WHERE product_id = $1 AND guest_type = $2)`,
      [productId, guestType, amount],
    );
  }
  return productId;
}

export async function seed(client, { users = true, passwordRounds = 10 } = {}) {
  const outletIds = {};
  const hubIds = {};
  for (const hub of HUBS) {
    const { rows } = await client.query(
      `INSERT INTO hubs (code, name) VALUES ($1, $2) ON CONFLICT (code) DO UPDATE SET code = EXCLUDED.code RETURNING id`,
      [hub.code, hub.name],
    );
    hubIds[hub.code] = rows[0].id;
    for (const name of hub.outlets) {
      const { rows: o } = await client.query(
        `INSERT INTO outlets (hub_id, name) VALUES ($1, $2) ON CONFLICT (hub_id, name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
        [hubIds[hub.code], name],
      );
      outletIds[`${hub.code}/${name}`] = o[0].id;
    }
  }

  for (const lessee of LESSEES) {
    const { rows } = await client.query(
      `INSERT INTO lessees (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
      [lessee.name],
    );
    for (const domain of lessee.domains) {
      await client.query(`INSERT INTO lessee_domains (lessee_id, domain) VALUES ($1, $2) ON CONFLICT (domain) DO NOTHING`, [
        rows[0].id,
        domain,
      ]);
    }
  }

  const lunchProductId = await ensureProductWithPrices(client, {
    kind: 'lunch',
    name: LUNCH.name,
    description: LUNCH.description,
    internalOre: LUNCH.internalOre,
    externalOre: LUNCH.externalOre,
  });

  // Takeaway (fase 2): kun når migration 004 er kørt.
  const takeawayProductIds = {};
  if (await tableExists(client, 'takeaway_settings')) {
    for (const p of TAKEAWAY_PRODUCTS) {
      const id = await ensureProductWithPrices(client, {
        kind: 'takeaway',
        ...p,
        internalOre: TAKEAWAY_PRICE_ORE,
        externalOre: TAKEAWAY_PRICE_ORE,
      });
      takeawayProductIds[p.name] = id;
    }
    // Ét takeaway-salgssted pr. HUB (Kantinen); hvilket i HUB1 er stamdata (spec2 Assumptions).
    const takeawayOutlets = ['HUB1/Kantinen', 'HUB2/Kantinen', 'HUB3/Kantinen'];
    for (const key of takeawayOutlets) {
      await client.query(
        `INSERT INTO takeaway_settings (outlet_id, weekdays, window_start, window_end, slot_minutes, order_cutoff, horizon_days)
         VALUES ($1, '{1,2,3,4,5}', '15:00', '17:00', 15, '14:00', 5) ON CONFLICT (outlet_id) DO NOTHING`,
        [outletIds[key]],
      );
      for (const id of Object.values(takeawayProductIds)) {
        await client.query(`INSERT INTO product_outlets (product_id, outlet_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [
          id,
          outletIds[key],
        ]);
      }
    }
  }

  const userIds = {};
  if (users) {
    const hash = await bcrypt.hash(TEST_PASSWORD, passwordRounds);
    for (const u of TEST_USERS) {
      const { rows } = await client.query(
        `INSERT INTO users (email, password_hash, name, role, default_hub_id, declared_guest_type, confirmed_guest_type,
                            guest_type_confirmed_by, guest_type_confirmed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $8::text IS NULL THEN NULL ELSE now() END)
         ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email RETURNING id`,
        [
          u.email,
          hash,
          u.name,
          u.role,
          hubIds[u.hub],
          u.confirmedInternal || u.declaredInternal ? 'internal' : 'external',
          u.confirmedInternal ? 'internal' : 'external',
          u.confirmedInternal ? 'admin' : null,
        ],
      );
      userIds[u.email] = rows[0].id;
      for (const key of u.staffOutlets ?? []) {
        await client.query(`INSERT INTO staff_outlets (user_id, outlet_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [
          rows[0].id,
          outletIds[key],
        ]);
      }
    }
  }

  return { hubIds, outletIds, lunchProductId, takeawayProductIds, userIds };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('BEGIN');
    await seed(client);
    await client.query('COMMIT');
    console.log('Testdata indlæst');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}
