import bcrypt from 'bcryptjs';
import { pool, withTransaction } from '../src/db/index.js';
import { config } from '../src/config.js';
import { seedFictionalLessees } from './fictional-lessees.js';

const locations = [
  // Demo labels only; the source material confirms HUB1–3, not these official names.
  { code: 'HUB1', name: 'HUB Nord', outlets: ['Kantinen', 'Kayīs', 'Madboderne'] },
  { code: 'HUB2', name: 'HUB Syd', outlets: ['Kantinen'] },
  { code: 'HUB3', name: 'HUB Vest', outlets: ['Kantinen'] },
];

export async function seedDatabase(db = pool) {
  await withTransaction(async (client) => {
    const hubs = new Map();
    for (const hub of locations) {
      const { rows } = await client.query(`INSERT INTO hubs (code,name) VALUES ($1,$2)
        ON CONFLICT(code) DO UPDATE SET name=EXCLUDED.name, active=true RETURNING id`, [hub.code, hub.name]);
      hubs.set(hub.code, rows[0].id);
      for (const outletName of hub.outlets) await client.query(`INSERT INTO outlets(hub_id,name) VALUES($1,$2)
        ON CONFLICT(hub_id,name) DO UPDATE SET active=true`, [rows[0].id, outletName]);
    }
    await client.query(`INSERT INTO takeaway_settings(hub_id,dish,description,unit_price_ore)
      SELECT id,CASE code WHEN 'HUB1' THEN 'Dagens grønne gryde' WHEN 'HUB2' THEN 'Dagens pastaret' ELSE 'Dagens varme ret' END,
        'Fiktiv demonstrationsret – den faktiske menu afklares med Madkastellet.',6500
      FROM hubs WHERE code IN ('HUB1','HUB2','HUB3') ON CONFLICT DO NOTHING`);
    const existingProduct = await client.query("SELECT id FROM products WHERE kind='lunch' AND name='Frokost' LIMIT 1");
    const productId = existingProduct.rows[0]?.id ?? (await client.query(`INSERT INTO products(kind,name,description)
      VALUES('lunch','Frokost','Dagens frokost fra Madkastellet') RETURNING id`)).rows[0].id;
    for (const [type, amount] of [['internal', 3095], ['external', 6190]]) {
      await client.query(`INSERT INTO prices(product_id,guest_type,amount_ore) VALUES($1,$2,$3) ON CONFLICT DO NOTHING`, [productId, type, amount]);
    }
    await client.query(`INSERT INTO lessees(name) VALUES('Demo Virksomhed') ON CONFLICT(name) DO NOTHING`);
    const { rows: lessees } = await client.query("SELECT id FROM lessees WHERE name='Demo Virksomhed'");
    for (const domain of ['madkastellet-demo.dk']) await client.query('INSERT INTO lessee_domains(lessee_id,domain) VALUES($1,$2) ON CONFLICT(domain) DO NOTHING', [lessees[0].id, domain]);
    await seedFictionalLessees(client);

    const passwordHash = await bcrypt.hash(config.DEMO_PASSWORD, 12);
    const users = [
      ['gaest@demo.local', 'Demo Gæst', 'guest', hubs.get('HUB1'), 'external', 'external'],
      ['intern@demo.local', 'Intern Gæst', 'guest', hubs.get('HUB1'), 'internal', 'internal'],
      ['afventer@demo.local', 'Afventende Gæst', 'guest', hubs.get('HUB2'), 'internal', 'external'],
      ['personale@demo.local', 'Køkkenpersonale', 'staff', null, 'external', 'external'],
      ['admin@demo.local', 'Demo Administrator', 'admin', null, 'external', 'external'],
    ];
    for (const [email,name,role,hubId,declared,confirmed] of users) await client.query(`INSERT INTO users(email,password_hash,name,role,default_hub_id,declared_guest_type,confirmed_guest_type,guest_type_confirmed_by,guest_type_confirmed_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,CASE WHEN $7='internal' THEN 'admin' ELSE NULL END,CASE WHEN $7='internal' THEN now() ELSE NULL END)
      ON CONFLICT(email) DO UPDATE SET password_hash=EXCLUDED.password_hash,name=EXCLUDED.name,role=EXCLUDED.role,default_hub_id=EXCLUDED.default_hub_id,declared_guest_type=EXCLUDED.declared_guest_type,confirmed_guest_type=EXCLUDED.confirmed_guest_type`,
      [email,passwordHash,name,role,hubId,declared,confirmed]);
  }, db);
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  try { await seedDatabase(); process.stdout.write('Demodata er klar.\n'); }
  finally { await pool.end(); }
}
