// Admin: brugere, bekræftelse af intern gæstetype og lejere med maildomæner (FR-003, FR-022, T053).
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../db/index.js';
import { errors } from '../../middleware/errors.js';
import { validate, idParams } from '../../middleware/validate.js';
import { setConfirmedGuestType, toUserDto } from './users.service.js';

const lesseeInput = z
  .object({
    name: z.string().trim().min(1).max(100),
    active: z.boolean(),
    domains: z
      .array(
        z
          .string()
          .trim()
          .toLowerCase()
          .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'Ugyldigt domæne'),
      )
      .max(20),
  })
  .strict();

async function listLessees(id = null) {
  const { rows } = await query(
    `SELECT l.id, l.name, l.active, COALESCE(array_agg(d.domain::text ORDER BY d.domain) FILTER (WHERE d.id IS NOT NULL), '{}') AS domains
     FROM lessees l LEFT JOIN lessee_domains d ON d.lessee_id = l.id
     WHERE ($1::uuid IS NULL OR l.id = $1) GROUP BY l.id ORDER BY l.name`,
    [id],
  );
  return rows;
}

async function saveDomains(client, lesseeId, domains) {
  await client.query(`DELETE FROM lessee_domains WHERE lessee_id = $1`, [lesseeId]);
  for (const domain of domains) {
    try {
      await client.query(`INSERT INTO lessee_domains (lessee_id, domain) VALUES ($1, $2)`, [lesseeId, domain]);
    } catch (err) {
      if (err.code === '23505') throw errors.conflict('DOMAIN_EXISTS', `Domænet ${domain} er allerede knyttet til en anden lejer.`);
      throw err;
    }
  }
}

export function userAdminRoutes() {
  const r = Router();

  r.get(
    '/admin/users',
    validate({ query: z.object({ pendingGuestType: z.enum(['true', 'false']).optional(), q: z.string().max(100).optional() }).strict() }),
    async (req, res) => {
      const { pendingGuestType, q } = req.valid.query;
      const { rows } = await query(
        `SELECT id, email, name, role, default_hub_id, declared_guest_type, confirmed_guest_type, guest_type_confirmed_by
         FROM users
         WHERE ($1::boolean IS NOT TRUE OR (role = 'guest' AND declared_guest_type = 'internal' AND confirmed_guest_type = 'external'))
           AND ($2::text IS NULL OR name ILIKE '%' || $2 || '%' OR email ILIKE '%' || $2 || '%')
         ORDER BY name LIMIT 200`,
        [pendingGuestType === 'true', q ?? null],
      );
      res.json(rows.map(toUserDto));
    },
  );

  r.post(
    '/admin/users/:id/guest-type',
    validate({ params: idParams, body: z.object({ confirmedGuestType: z.enum(['internal', 'external']) }).strict() }),
    async (req, res) => {
      const user = await setConfirmedGuestType(req.valid.params.id, req.valid.body.confirmedGuestType, 'admin');
      if (!user) throw errors.notFound('Brugeren findes ikke.');
      res.json(toUserDto(user));
    },
  );

  r.get('/admin/lessees', async (req, res) => res.json(await listLessees()));

  r.post('/admin/lessees', validate({ body: lesseeInput.partial({ active: true, domains: true }) }), async (req, res) => {
    const { name, active = true, domains = [] } = req.valid.body;
    const id = await withTransaction(async (client) => {
      let rows;
      try {
        ({ rows } = await client.query(`INSERT INTO lessees (name, active) VALUES ($1, $2) RETURNING id`, [name, active]));
      } catch (err) {
        if (err.code === '23505') throw errors.conflict('LESSEE_EXISTS', 'Der findes allerede en lejer med det navn.');
        throw err;
      }
      await saveDomains(client, rows[0].id, domains);
      return rows[0].id;
    });
    res.status(201).json((await listLessees(id))[0]);
  });

  r.patch('/admin/lessees/:id', validate({ params: idParams, body: lesseeInput.partial() }), async (req, res) => {
    const { name, active, domains } = req.valid.body;
    await withTransaction(async (client) => {
      const { rows } = await client.query(
        `UPDATE lessees SET name = COALESCE($2, name), active = COALESCE($3, active) WHERE id = $1 RETURNING id`,
        [req.valid.params.id, name ?? null, active ?? null],
      );
      if (!rows[0]) throw errors.notFound('Lejeren findes ikke.');
      if (domains) await saveDomains(client, rows[0].id, domains);
    });
    res.json((await listLessees(req.valid.params.id))[0]);
  });

  return r;
}
