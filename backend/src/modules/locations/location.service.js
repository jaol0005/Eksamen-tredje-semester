// HUB'er og salgssteder (FR-002, FR-026, C9). Modulet ejer tabellerne hubs og sales_points.
import { ConflictError, NotFoundError } from '../../http/errors.js';

export function toSalesPoint(row, { includePosName = false } = {}) {
  return {
    id: row.id,
    hubId: row.hub_id,
    hubCode: row.hub_code,
    name: row.name,
    ...(includePosName ? { posName: row.pos_name } : {}),
    active: row.active,
  };
}

export function toHub(row) {
  return { id: row.id, code: row.code, name: row.name, active: row.active };
}

/** @param {{ db: ReturnType<typeof import('../../db/index.js').createDb> }} deps */
export function createLocationService({ db }) {
  const SALES_POINT_SELECT = `
    SELECT sp.id, sp.hub_id, h.code AS hub_code, sp.name, sp.pos_name, sp.active,
           h.active AS hub_active
      FROM sales_points sp JOIN hubs h ON h.id = sp.hub_id`;

  /** Aktive HUB'er med deres aktive salgssteder. */
  async function listActiveHubs() {
    const hubs = await db.query(
      `SELECT id, code, name, active FROM hubs WHERE active ORDER BY code`,
    );
    const points = await db.query(
      `${SALES_POINT_SELECT} WHERE sp.active AND h.active ORDER BY h.code, sp.name`,
    );
    return hubs.rows.map((h) => ({
      ...toHub(h),
      salesPoints: points.rows.filter((p) => p.hub_id === h.id).map((p) => toSalesPoint(p)),
    }));
  }

  /** Aktive salgssteder, evt. for én HUB. */
  async function listActiveSalesPoints(hubId) {
    const { rows } = await db.query(
      `${SALES_POINT_SELECT}
        WHERE sp.active AND h.active AND ($1::uuid IS NULL OR sp.hub_id = $1)
        ORDER BY h.code, sp.name`,
      [hubId ?? null],
    );
    return rows.map((r) => toSalesPoint(r));
  }

  async function getHub(id) {
    const { rows } = await db.query(`SELECT id, code, name, active FROM hubs WHERE id = $1`, [id]);
    return rows[0] ? toHub(rows[0]) : null;
  }

  /** En aktiv HUB eller null. */
  async function getActiveHub(id) {
    const hub = await getHub(id);
    return hub?.active ? hub : null;
  }

  async function getSalesPoint(id) {
    const { rows } = await db.query(`${SALES_POINT_SELECT} WHERE sp.id = $1`, [id]);
    return rows[0] ?? null;
  }

  /**
   * Salgsstedet, hvis det og dets HUB er aktive. 404, hvis det ikke findes, og 409 INACTIVE,
   * hvis det er deaktiveret (FR-026).
   */
  async function getActiveSalesPoint(id) {
    const row = await getSalesPoint(id);
    if (!row) throw new NotFoundError('Salgsstedet findes ikke. Vælg et andet salgssted.');
    if (!row.active || !row.hub_active) {
      throw new ConflictError(
        'INACTIVE',
        'Salgsstedet er lukket for køb i appen. Vælg et andet salgssted.',
      );
    }
    return { ...toSalesPoint(row), hubActive: row.hub_active };
  }

  return {
    listActiveHubs,
    listActiveSalesPoints,
    getHub,
    getActiveHub,
    getSalesPoint,
    getActiveSalesPoint,
  };
}
