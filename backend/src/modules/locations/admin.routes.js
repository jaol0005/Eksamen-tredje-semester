// Admin: HUB'er og salgssteder inkl. pos_name og deaktivering (FR-026). Kun rollen admin.
// En deaktiveret HUB eller et deaktiveret salgssted forsvinder fra menuen, og nye køb giver
// 409 INACTIVE; tidligere betalinger røres ikke.
import { Router } from 'express';
import { z } from 'zod';
import { ConflictError, NotFoundError } from '../../http/errors.js';
import { validate } from '../../http/validate.js';
import { toHub, toSalesPoint } from './location.service.js';

const nonEmpty = z.string().trim().min(1).max(100);
const atLeastOne = (b) => Object.keys(b).length > 0;
const atLeastOneMessage = { message: 'Angiv mindst ét felt at ændre.' };

const hubCreate = z.object({ code: z.string().regex(/^[A-Z0-9]{2,10}$/), name: nonEmpty }).strict();
const hubUpdate = z
  .object({ name: nonEmpty.optional(), active: z.boolean().optional() })
  .strict()
  .refine(atLeastOne, atLeastOneMessage);
const salesPointCreate = z.object({ hubId: z.uuid(), name: nonEmpty, posName: nonEmpty }).strict();
const salesPointUpdate = z
  .object({
    name: nonEmpty.optional(),
    posName: nonEmpty.optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine(atLeastOne, atLeastOneMessage);

const idParams = (name) => z.object({ [name]: z.uuid() }).strict();

/** Unikhedsbrud (kode, pos_name, navn pr. HUB) → 409 CONFLICT med en dansk besked. */
function conflictFor(err) {
  if (err.code !== '23505') return err;
  const c = String(err.constraint);
  if (c.includes('pos_name')) {
    return new ConflictError(
      'CONFLICT',
      'Kassenavnet (pos_name) bruges allerede af et andet salgssted.',
    );
  }
  if (c.includes('hub_name')) {
    return new ConflictError('CONFLICT', 'HUB’en har allerede et salgssted med det navn.');
  }
  if (c.includes('code')) {
    return new ConflictError('CONFLICT', 'Der findes allerede en HUB med den kode.');
  }
  return new ConflictError('CONFLICT', 'Oplysningerne findes allerede.');
}

const SALES_POINT_SELECT = `
  SELECT sp.id, sp.hub_id, h.code AS hub_code, sp.name, sp.pos_name, sp.active
    FROM sales_points sp JOIN hubs h ON h.id = sp.hub_id`;

/**
 * @param {{
 *   db: ReturnType<typeof import('../../db/index.js').createDb>,
 *   auth: ReturnType<typeof import('../../http/auth.js').createAuth>,
 * }} deps
 */
export function createLocationAdminRoutes({ db, auth }) {
  const router = Router();
  const admin = auth.requireRole('admin');
  const adminSalesPoint = (row) => toSalesPoint(row, { includePosName: true });

  async function salesPointById(id) {
    const { rows } = await db.query(`${SALES_POINT_SELECT} WHERE sp.id = $1`, [id]);
    return rows[0];
  }

  router.get('/admin/hubs', admin, async (_req, res) => {
    const hubs = await db.query(`SELECT id, code, name, active FROM hubs ORDER BY code`);
    const points = await db.query(`${SALES_POINT_SELECT} ORDER BY h.code, sp.name`);
    res.json(
      hubs.rows.map((h) => ({
        ...toHub(h),
        salesPoints: points.rows.filter((p) => p.hub_id === h.id).map(adminSalesPoint),
      })),
    );
  });

  router.post('/admin/hubs', admin, validate({ body: hubCreate }), async (req, res) => {
    try {
      const { rows } = await db.query(
        `INSERT INTO hubs (code, name) VALUES ($1, $2) RETURNING id, code, name, active`,
        [req.body.code, req.body.name],
      );
      res.status(201).json({ ...toHub(rows[0]), salesPoints: [] });
    } catch (err) {
      throw conflictFor(err);
    }
  });

  router.patch(
    '/admin/hubs/:hubId',
    admin,
    validate({ params: idParams('hubId'), body: hubUpdate }),
    async (req, res) => {
      const { rows } = await db.query(
        `UPDATE hubs SET name = COALESCE($2, name), active = COALESCE($3, active)
          WHERE id = $1 RETURNING id, code, name, active`,
        [req.validated.params.hubId, req.body.name ?? null, req.body.active ?? null],
      );
      if (!rows[0]) throw new NotFoundError("HUB'en findes ikke.");
      res.json(toHub(rows[0]));
    },
  );

  router.get('/admin/sales-points', admin, async (_req, res) => {
    const { rows } = await db.query(`${SALES_POINT_SELECT} ORDER BY h.code, sp.name`);
    res.json(rows.map(adminSalesPoint));
  });

  router.post(
    '/admin/sales-points',
    admin,
    validate({ body: salesPointCreate }),
    async (req, res) => {
      const hub = await db.query(`SELECT 1 FROM hubs WHERE id = $1`, [req.body.hubId]);
      if (!hub.rows[0]) throw new NotFoundError("HUB'en findes ikke.");
      try {
        const { rows } = await db.query(
          `INSERT INTO sales_points (hub_id, name, pos_name) VALUES ($1, $2, $3) RETURNING id`,
          [req.body.hubId, req.body.name, req.body.posName],
        );
        res.status(201).json(adminSalesPoint(await salesPointById(rows[0].id)));
      } catch (err) {
        throw conflictFor(err);
      }
    },
  );

  router.patch(
    '/admin/sales-points/:salesPointId',
    admin,
    validate({ params: idParams('salesPointId'), body: salesPointUpdate }),
    async (req, res) => {
      const id = req.validated.params.salesPointId;
      try {
        const { rowCount } = await db.query(
          `UPDATE sales_points
              SET name = COALESCE($2, name), pos_name = COALESCE($3, pos_name),
                  active = COALESCE($4, active)
            WHERE id = $1`,
          [id, req.body.name ?? null, req.body.posName ?? null, req.body.active ?? null],
        );
        if (!rowCount) throw new NotFoundError('Salgsstedet findes ikke.');
      } catch (err) {
        throw conflictFor(err);
      }
      res.json(adminSalesPoint(await salesPointById(id)));
    },
  );

  return router;
}
