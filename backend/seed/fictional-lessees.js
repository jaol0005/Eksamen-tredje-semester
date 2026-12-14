import { pool, withTransaction } from '../src/db/index.js';

// HUBs are demonstration associations; the current lessee model has no HUB column.
export const fictionalLessees = [
  { name:'Nordic Demo', domain:'nordic.example', hub:'HUB1' },
  { name:'Future Design', domain:'futuredesign.example', hub:'HUB2' },
  { name:'Urban Solutions', domain:'urbansolutions.example', hub:'HUB3' },
];

export async function seedFictionalLessees(db = pool) {
  const seed = async (client) => {
    for (const { name, domain } of fictionalLessees) {
      await client.query('INSERT INTO lessees(name) VALUES($1) ON CONFLICT(name) DO NOTHING', [name]);
      await client.query(`INSERT INTO lessee_domains(lessee_id,domain)
        SELECT id,$2 FROM lessees WHERE name=$1 ON CONFLICT(domain) DO NOTHING`, [name,domain]);
      const { rows } = await client.query(`SELECT 1 FROM lessee_domains d JOIN lessees l ON l.id=d.lessee_id
        WHERE l.name=$1 AND l.active AND d.domain=$2`, [name,domain]);
      if (!rows.length) throw new Error('Fiktivt domæne er allerede optaget eller lejeren er inaktiv.');
    }
  };
  return db === pool ? withTransaction(seed, db) : seed(db);
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  try { await seedFictionalLessees(); process.stdout.write('Fiktive lejerdomæner er klar.\n'); }
  finally { await pool.end(); }
}
