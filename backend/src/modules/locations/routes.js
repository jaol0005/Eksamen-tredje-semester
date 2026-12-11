import { Router } from 'express';
import { pool } from '../../db/index.js';
import { authenticate, requireRole, requireMutationProtection } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { z } from 'zod';

const router = Router();
const hubInput = z.object({ code: z.string().regex(/^HUB[1-3]$/), name: z.string().trim().min(1).max(120), active: z.boolean().optional() }).strict();
const outletInput = z.object({ hubId: z.string().uuid(), name: z.string().trim().min(1).max(120), active: z.boolean().optional(), lunchOpen: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(), lunchClose: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional() }).strict();

router.get('/hubs', async (_request, response) => {
  const { rows } = await pool.query(`SELECT h.id, h.code, h.name, h.active,
      COALESCE(json_agg(json_build_object('id',o.id,'hubId',o.hub_id,'hubCode',h.code,'hubName',h.name,'name',o.name,'active',o.active,'lunchClose',to_char(o.lunch_close,'HH24:MI'),'lunchOpen',to_char(o.lunch_open,'HH24:MI'))) FILTER (WHERE o.id IS NOT NULL), '[]') AS outlets
    FROM hubs h LEFT JOIN outlets o ON o.hub_id=h.id AND o.active=true
    WHERE h.active=true GROUP BY h.id ORDER BY h.code`);
  return response.json(rows);
});

router.get('/outlets', authenticate, async (request, response) => {
  const hubId = request.query.hubId;
  const { rows } = await pool.query(`SELECT o.id, o.hub_id AS "hubId", o.name, h.code AS "hubCode", h.name AS "hubName"
    FROM outlets o JOIN hubs h ON h.id=o.hub_id WHERE o.active=true AND h.active=true
      AND ($1::uuid IS NULL OR o.hub_id=$1) ORDER BY h.code,o.name`, [hubId || null]);
  return response.json(rows);
});

router.get('/admin/hubs', authenticate, requireRole('admin'), async (_request, response) => {
  const { rows } = await pool.query(`SELECT h.id,h.code,h.name,h.active,
    COALESCE(json_agg(json_build_object('id',o.id,'name',o.name,'active',o.active,'lunchClose',to_char(o.lunch_close,'HH24:MI'),'lunchOpen',to_char(o.lunch_open,'HH24:MI'))) FILTER (WHERE o.id IS NOT NULL),'[]') outlets
    FROM hubs h LEFT JOIN outlets o ON o.hub_id=h.id GROUP BY h.id ORDER BY h.code`);
  return response.json(rows);
});
router.post('/admin/hubs', authenticate, requireMutationProtection, requireRole('admin'), validate(hubInput), async (request, response) => {
  const { rows } = await pool.query('INSERT INTO hubs (code,name,active) VALUES ($1,$2,COALESCE($3,true)) RETURNING id,code,name,active', [request.body.code,request.body.name,request.body.active]);
  return response.status(201).json(rows[0]);
});
router.patch('/admin/hubs/:id', authenticate, requireMutationProtection, requireRole('admin'), validate(hubInput.partial()), async (request, response) => {
  const { rows } = await pool.query(`UPDATE hubs SET code=COALESCE($2,code),name=COALESCE($3,name),active=COALESCE($4,active) WHERE id=$1 RETURNING id,code,name,active`, [request.params.id,request.body.code ?? null,request.body.name ?? null,request.body.active ?? null]);
  return rows[0] ? response.json(rows[0]) : response.status(404).json({ code:'NOT_FOUND',message:'HUB blev ikke fundet.' });
});
router.post('/admin/outlets', authenticate, requireMutationProtection, requireRole('admin'), validate(outletInput), async (request, response) => {
  const { rows } = await pool.query(`INSERT INTO outlets (hub_id,name,active,lunch_close,lunch_open) VALUES ($1,$2,COALESCE($3,true),COALESCE($4::time,'14:00'::time),COALESCE($5::time,'11:00'::time)) RETURNING id,hub_id AS "hubId",name,active`, [request.body.hubId,request.body.name,request.body.active,request.body.lunchClose ?? null,request.body.lunchOpen ?? null]);
  return response.status(201).json(rows[0]);
});
router.patch('/admin/outlets/:id', authenticate, requireMutationProtection, requireRole('admin'), validate(outletInput.partial()), async (request, response) => {
  const { rows } = await pool.query(`UPDATE outlets SET hub_id=COALESCE($2,hub_id),name=COALESCE($3,name),active=COALESCE($4,active),lunch_close=COALESCE($5::time,lunch_close),lunch_open=COALESCE($6::time,lunch_open) WHERE id=$1 RETURNING id,hub_id AS "hubId",name,active`, [request.params.id,request.body.hubId ?? null,request.body.name ?? null,request.body.active ?? null,request.body.lunchClose ?? null,request.body.lunchOpen ?? null]);
  return rows[0] ? response.json(rows[0]) : response.status(404).json({ code:'NOT_FOUND',message:'Salgssted blev ikke fundet.' });
});

router.get('/admin/outlets/:id/closures', authenticate, requireRole('admin'), async (request,response) => {
  const { rows } = await pool.query('SELECT service_date AS date,reason FROM outlet_closures WHERE outlet_id=$1 ORDER BY service_date', [request.params.id]);
  return response.json(rows);
});
router.post('/admin/outlets/:id/closures', authenticate, requireMutationProtection, requireRole('admin'), validate(z.object({date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),reason:z.string().max(200).default('')}).strict()), async (request,response) => {
  const { rows } = await pool.query('INSERT INTO outlet_closures(outlet_id,service_date,reason) VALUES($1,$2,$3) ON CONFLICT(outlet_id,service_date) DO UPDATE SET reason=EXCLUDED.reason RETURNING service_date AS date,reason', [request.params.id,request.body.date,request.body.reason]);
  return response.status(201).json(rows[0]);
});
router.delete('/admin/outlets/:id/closures/:date', authenticate, requireMutationProtection, requireRole('admin'), async (request,response) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(request.params.date)) return response.status(400).json({code:'INVALID_REQUEST',message:'Ugyldig dato.'});
  await pool.query('DELETE FROM outlet_closures WHERE outlet_id=$1 AND service_date=$2', [request.params.id,request.params.date]);
  return response.status(204).end();
});

export default router;
