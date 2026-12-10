// Admin: lejere med maildomæner og bekræftelse af gæstetyper (FR-026, FR-027).
// Domæner gemmes med små bogstaver og uden "@" (kontrakten afviser andre former).
import { Router } from 'express';
import { z } from 'zod';
import { ConflictError, NotFoundError } from '../../http/errors.js';
import { validate } from '../../http/validate.js';
import { USER_COLUMNS, toUser } from './user.service.js';

const domain = z
  .string()
  .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'Skriv domænet med små bogstaver uden @, fx nordlys.dk.');
const domains = z.array(domain).min(1).max(20);
const name = z.string().trim().min(1).max(100);

const tenantCreate = z.object({ name, domains }).strict();
const tenantUpdate = z
  .object({ name: name.optional(), active: z.boolean().optional(), domains: domains.optional() })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: 'Angiv mindst ét felt at ændre.' });

const usersQuery = z
  .object({
    unconfirmedInternal: z.enum(['true', 'false']).optional(),
    q: z.string().trim().max(100).optional(),
  })
  .strict();

const guestTypeBody = z.object({ confirmedGuestType: z.enum(['internal', 'external']) }).strict();

function tenantConflict(err) {
  if (err.code !== '23505') return err;
  return String(err.constraint).includes('domain')
    ? new ConflictError('CONFLICT', 'Et af domænerne bruges allerede af en anden lejer.')
    : new ConflictError('CONFLICT', 'Der findes allerede en lejer med det navn.');
}

/**
 * @param {{
 *   db: ReturnType<typeof import('../../db/index.js').createDb>,
 *   auth: ReturnType<typeof import('../../http/auth.js').createAuth>,
 * }} deps
 */
export function createUserAdminRoutes({ db, auth }) {
  const router = Router();
  const admin = auth.requireRole('admin');

  async function tenants(q, where = 'true', params = []) {
    const { rows } = await q.query(
      `SELECT t.id, t.name, t.active,
              COALESCE(array_agg(d.domain::text ORDER BY d.domain) FILTER (WHERE d.id IS NOT NULL),
                       '{}') AS domains
         FROM tenants t LEFT JOIN tenant_email_domains d ON d.tenant_id = t.id
        WHERE ${where}
        GROUP BY t.id ORDER BY t.name`,
      params,
    );
    return rows.map((r) => ({ id: r.id, name: r.name, active: r.active, domains: r.domains }));
  }

  async function replaceDomains(tx, tenantId, list) {
    await tx.query(`DELETE FROM tenant_email_domains WHERE tenant_id = $1`, [tenantId]);
    for (const d of new Set(list)) {
      await tx.query(`INSERT INTO tenant_email_domains (tenant_id, domain) VALUES ($1, $2)`, [
        tenantId,
        d,
      ]);
    }
  }

  router.get('/admin/tenants', admin, async (_req, res) => {
    res.json(await tenants(db));
  });

  router.post('/admin/tenants', admin, validate({ body: tenantCreate }), async (req, res) => {
    try {
      const tenant = await db.withTransaction(async (tx) => {
        const { rows } = await tx.query(`INSERT INTO tenants (name) VALUES ($1) RETURNING id`, [
          req.body.name,
        ]);
        await replaceDomains(tx, rows[0].id, req.body.domains);
        return (await tenants(tx, 't.id = $1', [rows[0].id]))[0];
      });
      res.status(201).json(tenant);
    } catch (err) {
      throw tenantConflict(err);
    }
  });

  router.patch(
    '/admin/tenants/:tenantId',
    admin,
    validate({ params: z.object({ tenantId: z.uuid() }).strict(), body: tenantUpdate }),
    async (req, res) => {
      const id = req.validated.params.tenantId;
      try {
        const tenant = await db.withTransaction(async (tx) => {
          const { rowCount } = await tx.query(
            `UPDATE tenants SET name = COALESCE($2, name), active = COALESCE($3, active)
              WHERE id = $1`,
            [id, req.body.name ?? null, req.body.active ?? null],
          );
          if (!rowCount) throw new NotFoundError('Lejeren findes ikke.');
          if (req.body.domains) await replaceDomains(tx, id, req.body.domains);
          return (await tenants(tx, 't.id = $1', [id]))[0];
        });
        res.json(tenant);
      } catch (err) {
        throw tenantConflict(err);
      }
    },
  );

  router.get('/admin/users', admin, validate({ query: usersQuery }), async (req, res) => {
    const { unconfirmedInternal, q } = req.validated.query;
    const conditions = [];
    const params = [];
    if (unconfirmedInternal === 'true') {
      conditions.push(
        `role = 'guest' AND declared_guest_type = 'internal' AND confirmed_guest_type = 'external'`,
      );
    }
    if (q) {
      params.push(`%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
      conditions.push(
        `(name ILIKE $${params.length} OR email::text ILIKE $${params.length}
          OR work_email::text ILIKE $${params.length})`,
      );
    }
    const { rows } = await db.query(
      `SELECT ${USER_COLUMNS} FROM users
        ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
        ORDER BY name, email LIMIT 200`,
      params,
    );
    res.json(rows.map(toUser));
  });

  // Gælder fra næste køb; afventende betalinger beholder deres låste gæstetype (FR-008).
  router.put(
    '/admin/users/:userId/guest-type',
    admin,
    validate({ params: z.object({ userId: z.uuid() }).strict(), body: guestTypeBody }),
    async (req, res) => {
      const internal = req.body.confirmedGuestType === 'internal';
      const { rows } = await db.query(
        `UPDATE users
            SET confirmed_guest_type = $2,
                guest_type_confirmed_by = CASE WHEN $3 THEN 'admin' ELSE NULL END,
                guest_type_confirmed_at = CASE WHEN $3 THEN now() ELSE NULL END,
                declared_guest_type = CASE WHEN $3 THEN 'internal' ELSE declared_guest_type END,
                updated_at = now()
          WHERE id = $1 AND role = 'guest'
          RETURNING ${USER_COLUMNS}`,
        [req.validated.params.userId, req.body.confirmedGuestType, internal],
      );
      if (!rows[0]) throw new NotFoundError('Gæsten findes ikke.');
      res.json(toUser(rows[0]));
    },
  );

  return router;
}
