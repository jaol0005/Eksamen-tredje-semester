// HUB'er og salgssteder er separate entiteter (C9, FR-002, FR-021).
import { query } from '../../db/index.js';
import { errors } from '../../middleware/errors.js';

export const toOutletDto = (r) => ({ id: r.id, hubId: r.hub_id, hubCode: r.hub_code, name: r.name, active: r.active });
export const toHubDto = (r, outlets = []) => ({ id: r.id, code: r.code, name: r.name, active: r.active, outlets });

export async function listHubs({ includeInactive = false } = {}) {
  const { rows: hubs } = await query(`SELECT * FROM hubs ${includeInactive ? '' : 'WHERE active'} ORDER BY code`);
  const { rows: outlets } = await query(
    `SELECT o.*, h.code AS hub_code FROM outlets o JOIN hubs h ON h.id = o.hub_id ${includeInactive ? '' : 'WHERE o.active'} ORDER BY h.code, o.name`,
  );
  return hubs.map((h) => toHubDto(h, outlets.filter((o) => o.hub_id === h.id).map(toOutletDto)));
}

export async function listOutlets({ hubId } = {}) {
  const { rows } = await query(
    `SELECT o.*, h.code AS hub_code FROM outlets o JOIN hubs h ON h.id = o.hub_id
     WHERE o.active AND h.active AND ($1::uuid IS NULL OR o.hub_id = $1) ORDER BY h.code, o.name`,
    [hubId ?? null],
  );
  return rows.map(toOutletDto);
}

/** Salgssted med HUB; kaster 404, hvis det ikke findes, og 409, hvis det er lukket (FR-021). */
export async function getActiveOutlet(outletId, client = null) {
  const runner = client ?? { query };
  const { rows } = await runner.query(
    `SELECT o.*, h.code AS hub_code, h.name AS hub_name, (o.active AND h.active) AS is_open
     FROM outlets o JOIN hubs h ON h.id = o.hub_id WHERE o.id = $1`,
    [outletId],
  );
  if (!rows[0]) throw errors.notFound('Salgsstedet findes ikke. Vælg et andet salgssted.');
  if (!rows[0].is_open) throw errors.conflict('OUTLET_INACTIVE', 'Salgsstedet er lukket i appen. Vælg et andet salgssted.');
  return rows[0];
}

export async function createHub({ code, name, active = true }) {
  try {
    const { rows } = await query(`INSERT INTO hubs (code, name, active) VALUES ($1, $2, $3) RETURNING *`, [code, name, active]);
    return toHubDto(rows[0]);
  } catch (err) {
    if (err.code === '23505') throw errors.conflict('HUB_EXISTS', 'Der findes allerede en HUB med den kode. Vælg en anden kode.');
    throw err;
  }
}

export async function updateHub(id, { code, name, active }) {
  const { rows } = await query(
    `UPDATE hubs SET code = COALESCE($2, code), name = COALESCE($3, name), active = COALESCE($4, active) WHERE id = $1 RETURNING *`,
    [id, code ?? null, name ?? null, active ?? null],
  );
  if (!rows[0]) throw errors.notFound('HUB\'en findes ikke.');
  return toHubDto(rows[0]);
}

export async function createOutlet({ hubId, name, active = true }) {
  try {
    const { rows } = await query(
      `INSERT INTO outlets (hub_id, name, active) VALUES ($1, $2, $3)
       RETURNING *, (SELECT code FROM hubs WHERE id = $1) AS hub_code`,
      [hubId, name, active],
    );
    return toOutletDto(rows[0]);
  } catch (err) {
    if (err.code === '23503') throw errors.badRequest('HUB\'en findes ikke. Vælg en anden HUB.');
    if (err.code === '23505') throw errors.conflict('OUTLET_EXISTS', 'Der findes allerede et salgssted med det navn i HUB\'en.');
    throw err;
  }
}

export async function updateOutlet(id, { hubId, name, active }) {
  const { rows } = await query(
    `UPDATE outlets SET hub_id = COALESCE($2, hub_id), name = COALESCE($3, name), active = COALESCE($4, active)
     WHERE id = $1 RETURNING *, (SELECT code FROM hubs WHERE hubs.id = outlets.hub_id) AS hub_code`,
    [id, hubId ?? null, name ?? null, active ?? null],
  );
  if (!rows[0]) throw errors.notFound('Salgsstedet findes ikke.');
  return toOutletDto(rows[0]);
}
