import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../../db/index.js';
import { conflict, notFound } from '../../lib/errors.js';
import { authenticate, requireMutationProtection, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';

const router = Router();
const lesseeInput = z.object({ name: z.string().trim().min(1).max(160), domains: z.array(z.string().trim().toLowerCase().regex(/^(?!-)[a-z0-9-]+(?:\.[a-z0-9-]+)+$/).max(253)).max(20).default([]), active: z.boolean().default(true) }).strict();
const guestTypeInput = z.object({ confirmedGuestType: z.enum(['internal','external']) }).strict();
const idParams = z.object({ id:z.string().uuid() }).strict();

router.get('/admin/users', authenticate, requireRole('admin'), async (request,response) => {
  const pending = request.query.pendingGuestType === 'true';
  const q = typeof request.query.q === 'string' ? `%${request.query.q.trim()}%` : null;
  const { rows } = await pool.query(`SELECT id,email,name,role,default_hub_id AS "defaultHubId",declared_guest_type AS "declaredGuestType",confirmed_guest_type AS "confirmedGuestType"
    FROM users WHERE ($1::boolean=false OR (declared_guest_type='internal' AND confirmed_guest_type='external'))
      AND ($2::text IS NULL OR email::text ILIKE $2 OR name ILIKE $2) ORDER BY created_at DESC LIMIT 200`, [pending,q]);
  return response.json(rows);
});

router.post('/admin/users/:id/guest-type', authenticate, requireMutationProtection, requireRole('admin'), validate(idParams,'params'), validate(guestTypeInput), async (request,response) => {
  const user = await withTransaction(async (client) => {
    const { rows } = await client.query(`UPDATE users SET declared_guest_type=CASE WHEN $2='external' THEN 'external' ELSE declared_guest_type END,
        confirmed_guest_type=$2,guest_type_confirmed_by='admin',guest_type_confirmed_at=now()
      WHERE id=$1 RETURNING id,email,name,role,default_hub_id AS "defaultHubId",declared_guest_type AS "declaredGuestType",confirmed_guest_type AS "confirmedGuestType"`, [request.params.id,request.body.confirmedGuestType]);
    if (!rows[0]) return null;
    await client.query('UPDATE email_verifications SET used_at=now() WHERE user_id=$1 AND used_at IS NULL', [request.params.id]);
    return rows[0];
  });
  if (!user) throw notFound();
  return response.json(user);
});

router.get('/admin/lessees', authenticate, requireRole('admin'), async (_request,response) => {
  const { rows } = await pool.query(`SELECT l.id,l.name,l.active,COALESCE(array_agg(d.domain) FILTER (WHERE d.id IS NOT NULL),'{}') AS domains
    FROM lessees l LEFT JOIN lessee_domains d ON d.lessee_id=l.id GROUP BY l.id ORDER BY l.name`);
  return response.json(rows);
});

router.post('/admin/lessees', authenticate, requireMutationProtection, requireRole('admin'), validate(lesseeInput), async (request,response) => {
  try {
    const lessee = await withTransaction(async (client) => {
      const { rows } = await client.query('INSERT INTO lessees(name,active) VALUES($1,$2) RETURNING id,name,active', [request.body.name,request.body.active]);
      for (const domain of new Set(request.body.domains)) await client.query('INSERT INTO lessee_domains(lessee_id,domain) VALUES($1,$2)', [rows[0].id,domain]);
      return { ...rows[0], domains: [...new Set(request.body.domains)] };
    });
    return response.status(201).json(lessee);
  } catch (error) {
    if (error.code === '23505') throw conflict('Lejerens navn eller et e-maildomæne findes allerede.');
    throw error;
  }
});

router.patch('/admin/lessees/:id', authenticate, requireMutationProtection, requireRole('admin'), validate(idParams,'params'), validate(lesseeInput.partial()), async (request,response) => {
  const b = request.body;
  try {
    const lessee = await withTransaction(async (client) => {
      const { rows } = await client.query(`UPDATE lessees SET name=COALESCE($2,name),active=COALESCE($3,active) WHERE id=$1 RETURNING id,name,active`, [request.params.id,b.name ?? null,b.active ?? null]);
      if (!rows[0]) return null;
      if (b.domains) {
        await client.query('DELETE FROM lessee_domains WHERE lessee_id=$1', [request.params.id]);
        for (const domain of new Set(b.domains)) await client.query('INSERT INTO lessee_domains(lessee_id,domain) VALUES($1,$2)', [request.params.id,domain]);
      }
      const domains = b.domains ?? (await client.query('SELECT domain FROM lessee_domains WHERE lessee_id=$1 ORDER BY domain', [request.params.id])).rows.map((row) => row.domain);
      return { ...rows[0], domains };
    });
    if (!lessee) throw notFound();
    return response.json(lessee);
  } catch (error) {
    if (error.code === '23505') throw conflict('Lejerens navn eller et e-maildomæne findes allerede.');
    throw error;
  }
});

export default router;
