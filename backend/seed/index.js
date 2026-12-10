// Seed-data med idempotente upserts (C10, FR-002, FR-005). Køres af docker-entrypoint.sh,
// når SEED_ON_START=true, og kan køres igen uden at lave dubletter.
//
// pos_name skal være præcis navnet i kassefilernes filnavne
// (fx "HUB1 Kantinen 2026-09-01 - 2026-09-30.xlsx", research R9). Kassefilerne lå ikke i
// data/kassedata/ ved implementeringen (2026-12-09), så navnene følger formatet i R9 og
// kontraktens eksempel ("HUB1 Kayis"). T091 tjekker dem mod de rigtige filer.
import bcrypt from 'bcrypt';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { seedTakeaway } from './takeaway.js';

export const SEED_HUBS = [
  {
    code: 'HUB1',
    name: 'HUB1',
    salesPoints: [
      { name: 'Kantinen', posName: 'HUB1 Kantinen' },
      { name: 'Kayīs', posName: 'HUB1 Kayis' },
      { name: 'Madboderne', posName: 'HUB1 Madboderne' },
    ],
  },
  { code: 'HUB2', name: 'HUB2', salesPoints: [{ name: 'Kantinen', posName: 'HUB2 Kantinen' }] },
  { code: 'HUB3', name: 'HUB3', salesPoints: [{ name: 'Kantinen', posName: 'HUB3 Kantinen' }] },
];

export const SEED_PRICES = { internal: 3095, external: 6190 };
export const SEED_PRICE_VALID_FROM = '2026-01-01T00:00:00+01:00';

// Kassesystemets frokost-PLU'er (R9). Ukendte PLU'er tilføjes af importen som 'other'.
export const SEED_POS_ITEMS = [
  { plu: '378', name: 'Frokost intern', salesType: 'lunch', guestType: 'internal' },
  { plu: '381', name: 'Frokost ekstern', salesType: 'lunch', guestType: 'external' },
];

export const SEED_TENANTS = [
  { name: 'Nordlys A/S', domains: ['nordlys.test'] },
  { name: 'Havblik ApS', domains: ['havblik.test'] },
];

export const SEED_USERS = [
  { email: 'admin@madkastellet.test', name: 'Admin', role: 'admin' },
  { email: 'personale@madkastellet.test', name: 'Personale', role: 'staff' },
  { email: 'ekstern@madkastellet.test', name: 'Ekstern Gæst', role: 'guest' },
  {
    email: 'intern@madkastellet.test',
    name: 'Intern Gæst',
    role: 'guest',
    // Bekræftet intern via en verificeret arbejdsmail hos Nordlys A/S (FR-005a)
    workEmail: 'intern@nordlys.test',
    confirmedInternalBy: 'work_email',
  },
  {
    email: 'angivet-intern@madkastellet.test',
    name: 'Angivet Intern',
    role: 'guest',
    declaredInternal: true,
  },
];

/**
 * @param {{ query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }> }} db
 * @param {{ userPassword?: string, bcryptCost?: number, takeaway?: Parameters<typeof seedTakeaway>[1] }} options
 */
export async function seed(db, options = {}) {
  const { userPassword, bcryptCost = 12 } = options;
  const hubIds = {};
  for (const hub of SEED_HUBS) {
    const { rows } = await db.query(
      `INSERT INTO hubs (code, name) VALUES ($1, $2)
       ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [hub.code, hub.name],
    );
    hubIds[hub.code] = rows[0].id;
    for (const sp of hub.salesPoints) {
      await db.query(
        `INSERT INTO sales_points (hub_id, name, pos_name) VALUES ($1, $2, $3)
         ON CONFLICT (pos_name) DO UPDATE SET hub_id = EXCLUDED.hub_id, name = EXCLUDED.name`,
        [hubIds[hub.code], sp.name, sp.posName],
      );
    }
  }

  // Frokost og priser (Prisoversigt.xlsx: intern 30,95 kr., ekstern 61,90 kr.)
  let { rows: products } = await db.query(
    `SELECT id FROM products WHERE kind = 'lunch' AND name = 'Frokost'`,
  );
  if (products.length === 0) {
    ({ rows: products } = await db.query(
      `INSERT INTO products (kind, name, description)
       VALUES ('lunch', 'Frokost', 'Frokostbuffet – én frokost') RETURNING id`,
    ));
  }
  const lunchId = products[0].id;
  for (const [guestType, amountOre] of Object.entries(SEED_PRICES)) {
    await db.query(
      `INSERT INTO prices (product_id, guest_type, amount_ore, valid_from)
       SELECT $1, $2, $3, $4
        WHERE NOT EXISTS (SELECT 1 FROM prices WHERE product_id = $1 AND guest_type = $2)`,
      [lunchId, guestType, amountOre, SEED_PRICE_VALID_FROM],
    );
  }

  for (const item of SEED_POS_ITEMS) {
    await db.query(
      `INSERT INTO pos_items (plu_code, item_name, sales_type, guest_type) VALUES ($1, $2, $3, $4)
       ON CONFLICT (plu_code) DO UPDATE
         SET sales_type = EXCLUDED.sales_type, guest_type = EXCLUDED.guest_type,
             item_name = COALESCE(pos_items.item_name, EXCLUDED.item_name)`,
      [item.plu, item.name, item.salesType, item.guestType],
    );
  }

  for (const tenant of SEED_TENANTS) {
    const { rows } = await db.query(
      `INSERT INTO tenants (name) VALUES ($1)
       ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
      [tenant.name],
    );
    for (const domain of tenant.domains) {
      await db.query(
        `INSERT INTO tenant_email_domains (tenant_id, domain) VALUES ($1, $2)
         ON CONFLICT (domain) DO NOTHING`,
        [rows[0].id, domain],
      );
    }
  }

  if (userPassword) {
    const hash = await bcrypt.hash(userPassword, bcryptCost);
    const now = new Date();
    for (const u of SEED_USERS) {
      const internal = u.confirmedInternalBy === 'work_email';
      await db.query(
        `INSERT INTO users (email, password_hash, name, role, default_hub_id,
                            declared_guest_type, confirmed_guest_type,
                            guest_type_confirmed_by, guest_type_confirmed_at,
                            work_email, work_email_verified_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (email) DO NOTHING`,
        [
          u.email,
          hash,
          u.name,
          u.role,
          u.role === 'guest' ? hubIds.HUB1 : null,
          internal || u.declaredInternal ? 'internal' : 'external',
          internal ? 'internal' : 'external',
          internal ? 'work_email' : null,
          internal ? now : null,
          u.workEmail ?? null,
          u.workEmail ? now : null,
        ],
      );
    }
  }

  // Fase 2: takeaway-retter, priser og afhentningsopsætning for de tre kantiner.
  const takeaway = await seedTakeaway(db, options.takeaway);

  return { hubIds, lunchId, takeaway };
}

// Kørt som script: node seed/index.js
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { loadConfig } = await import('../src/config.js');
  const { createDb } = await import('../src/db/index.js');
  const config = loadConfig();
  const db = createDb(config, { max: 1 });
  try {
    if (!config.SEED_USER_PASSWORD) {
      console.warn('SEED_USER_PASSWORD mangler; testbrugerne oprettes ikke.');
    }
    await seed(db, { userPassword: config.SEED_USER_PASSWORD });
    console.log('Seed-data er indlæst.');
  } finally {
    await db.close();
  }
}
