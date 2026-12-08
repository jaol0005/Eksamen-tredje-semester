// Admin for takeaway (fase 2 T057, T058; FR-023, FR-024). Monteres bag admin-rollekontrollen i app.js.
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../db/index.js';
import { errors } from '../../middleware/errors.js';
import { validate } from '../../middleware/validate.js';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Skriv tiden som TT:MM');
const settingsBody = z
  .object({
    weekdays: z.array(z.number().int().min(1).max(7)).min(1, 'Vælg mindst én dag.'),
    windowStart: hhmm,
    windowEnd: hhmm,
    slotMinutes: z.number().int().min(5).max(60),
    orderCutoff: hhmm,
    horizonDays: z.number().int().min(0).max(14),
  })
  .strict()
  .refine((s) => s.windowStart < s.windowEnd, { message: 'Starttid skal være før sluttid.', path: ['windowEnd'] });

export function takeawayAdminRoutes() {
  const r = Router();

  r.get('/admin/takeaway-settings', async (req, res) => {
    const { rows } = await query(
      `SELECT o.id AS outlet_id, o.name, h.code AS hub_code, s.weekdays, to_char(s.window_start, 'HH24:MI') AS window_start,
              to_char(s.window_end, 'HH24:MI') AS window_end, s.slot_minutes, to_char(s.order_cutoff, 'HH24:MI') AS order_cutoff, s.horizon_days,
              COALESCE((SELECT array_agg(po.product_id) FROM product_outlets po WHERE po.outlet_id = o.id), '{}') AS product_ids
       FROM outlets o JOIN hubs h ON h.id = o.hub_id LEFT JOIN takeaway_settings s ON s.outlet_id = o.id
       ORDER BY h.code, o.name`,
    );
    res.json(
      rows.map((r) => ({
        outletId: r.outlet_id,
        name: r.name,
        hubCode: r.hub_code,
        productIds: r.product_ids,
        settings: r.weekdays
          ? {
              weekdays: r.weekdays,
              windowStart: r.window_start,
              windowEnd: r.window_end,
              slotMinutes: r.slot_minutes,
              orderCutoff: r.order_cutoff,
              horizonDays: r.horizon_days,
            }
          : null,
      })),
    );
  });

  r.put(
    '/admin/products/:productId/outlets',
    validate({ params: z.object({ productId: z.uuid() }).strict(), body: z.object({ outletIds: z.array(z.uuid()).max(50) }).strict() }),
    async (req, res) => {
      const { productId } = req.valid.params;
      await withTransaction(async (client) => {
        const { rows } = await client.query(`SELECT kind FROM products WHERE id = $1`, [productId]);
        if (!rows[0]) throw errors.notFound('Retten findes ikke.');
        if (rows[0].kind !== 'takeaway') throw errors.conflict('NOT_TAKEAWAY', 'Kun takeaway-retter kan knyttes til afhentningssteder.');
        await client.query(`DELETE FROM product_outlets WHERE product_id = $1`, [productId]);
        for (const outletId of new Set(req.valid.body.outletIds)) {
          await client.query(`INSERT INTO product_outlets (product_id, outlet_id) VALUES ($1, $2)`, [productId, outletId]).catch((err) => {
            if (err.code === '23503') throw errors.badRequest('Et af salgsstederne findes ikke.');
            throw err;
          });
        }
      });
      res.json({ productId, outletIds: [...new Set(req.valid.body.outletIds)] });
    },
  );

  r.put(
    '/admin/outlets/:outletId/takeaway-settings',
    validate({ params: z.object({ outletId: z.uuid() }).strict(), body: settingsBody }),
    async (req, res) => {
      const s = req.valid.body;
      const { rows } = await query(`SELECT 1 FROM outlets WHERE id = $1`, [req.valid.params.outletId]);
      if (!rows[0]) throw errors.notFound('Salgsstedet findes ikke.');
      await query(
        `INSERT INTO takeaway_settings (outlet_id, weekdays, window_start, window_end, slot_minutes, order_cutoff, horizon_days)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (outlet_id) DO UPDATE SET weekdays = EXCLUDED.weekdays, window_start = EXCLUDED.window_start,
           window_end = EXCLUDED.window_end, slot_minutes = EXCLUDED.slot_minutes, order_cutoff = EXCLUDED.order_cutoff,
           horizon_days = EXCLUDED.horizon_days`,
        [
          req.valid.params.outletId,
          [...new Set(s.weekdays)].sort(),
          s.windowStart,
          s.windowEnd,
          s.slotMinutes,
          s.orderCutoff,
          s.horizonDays,
        ],
      );
      res.json({ outletId: req.valid.params.outletId, ...s });
    },
  );

  return r;
}
