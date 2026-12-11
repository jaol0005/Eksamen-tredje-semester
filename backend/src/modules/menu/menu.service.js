// Ugens menu (feedback 11/12): menuen hentes fra menukilden og gemmes pr. dag i menu_days.
// Et job henter næste uges menu hver søndag. Findes en uge ikke, hentes den første gang nogen ser den,
// så appen også har en menu lige efter opstart.
import { query, withTransaction } from '../../db/index.js';
import { logger } from '../../lib/logger.js';
import { addDaysToDate, danishDate, danishWeekday } from '../../lib/time.js';

const WEEKDAY_NAMES = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];

/** Mandagen i den uge, datoen ligger i. */
export function weekStart(dateStr) {
  return addDaysToDate(dateStr, 1 - danishWeekday(dateStr));
}

const toDayDto = (r) => ({
  date: r.menu_date,
  weekday: WEEKDAY_NAMES[danishWeekday(r.menu_date) - 1],
  title: r.title,
  description: r.description,
});

export function createMenuService({ menuSource }) {
  async function readWeek(monday) {
    const { rows } = await query(
      `SELECT to_char(menu_date, 'YYYY-MM-DD') AS menu_date, title, description, source, fetched_at FROM menu_days
       WHERE menu_date BETWEEN $1 AND $2 ORDER BY menu_date`,
      [monday, addDaysToDate(monday, 6)],
    );
    return rows;
  }

  /** Henter ugen fra menukilden og erstatter den gemte menu for ugen. */
  async function refreshWeek(monday) {
    const sunday = addDaysToDate(monday, 6);
    const days = await menuSource.fetchWeek(monday, sunday);
    await withTransaction(async (client) => {
      await client.query(`DELETE FROM menu_days WHERE menu_date BETWEEN $1 AND $2`, [monday, sunday]);
      for (const d of days) {
        await client.query(
          `INSERT INTO menu_days (menu_date, title, description, source) VALUES ($1, $2, $3, $4)
           ON CONFLICT (menu_date) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description,
             source = EXCLUDED.source, fetched_at = now()`,
          [d.date, d.title, d.description, menuSource.name],
        );
      }
    });
    logger.info({ weekStart: monday, days: days.length, source: menuSource.name }, 'Ugens menu hentet');
    return days.length;
  }

  async function getWeek(dateStr = danishDate()) {
    const monday = weekStart(dateStr);
    let rows = await readWeek(monday);
    let unavailable = false;
    if (rows.length === 0) {
      try {
        await refreshWeek(monday);
        rows = await readWeek(monday);
      } catch (err) {
        logger.warn({ err: { message: err.message }, weekStart: monday }, 'Ugens menu kunne ikke hentes');
        unavailable = true;
      }
    }
    return {
      weekStart: monday,
      weekEnd: addDaysToDate(monday, 6),
      fetchedAt: rows[0] ? new Date(rows[0].fetched_at).toISOString() : null,
      unavailable,
      days: rows.map(toDayDto),
    };
  }

  async function getDay(dateStr = danishDate()) {
    const week = await getWeek(dateStr);
    return week.days.find((d) => d.date === dateStr) ?? null;
  }

  /** Søndagsjobbet: næste uges menu hentes én gang om søndagen (dansk tid). */
  async function runSundayFetch(now = new Date()) {
    const today = danishDate(now);
    if (danishWeekday(today) !== 7) return false;
    const nextMonday = addDaysToDate(today, 1);
    const { rows } = await query(
      `SELECT 1 FROM menu_days WHERE menu_date BETWEEN $1 AND $2 AND (fetched_at AT TIME ZONE 'Europe/Copenhagen')::date = $3 LIMIT 1`,
      [nextMonday, addDaysToDate(nextMonday, 6), today],
    );
    if (rows[0]) return false;
    await refreshWeek(nextMonday);
    return true;
  }

  return { getWeek, getDay, refreshWeek, runSundayFetch };
}
