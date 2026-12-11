// Ugens menu (feedback 11/12): hentes fra menukilden, gemmes pr. dag og hentes igen hver søndag.
import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import { createTestContext, USERS } from '../helpers.js';
import { query } from '../../src/db/index.js';
import { HttpMenuSource } from '../../src/adapters/menu-source/HttpMenuSource.js';
import { MenuSourceError } from '../../src/adapters/menu-source/MenuSource.js';

const ctx = createTestContext();
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

describe('ugens menu', () => {
  it('kræver login', async () => {
    expect((await ctx.api().get('/api/menu/week')).status).toBe(401);
  });

  it('henter ugen første gang og viser mandag–fredag', async () => {
    const res = await ctx.as(USERS.mette).get('/api/menu/week?date=2026-12-10');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ weekStart: '2026-12-07', weekEnd: '2026-12-13', unavailable: false });
    expect(res.body.days.map((d) => d.weekday)).toEqual(['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag']);
    expect(res.body.days[0]).toMatchObject({ date: '2026-12-07', title: expect.any(String) });
    const { rows } = await query(`SELECT count(*)::int AS n FROM menu_days`);
    expect(rows[0].n).toBe(5);
  });

  it('søndagsjobbet henter næste uge én gang, og kun om søndagen', async () => {
    const svc = ctx.modules.menu.service;
    expect(await svc.runSundayFetch(new Date('2026-12-12T10:00:00Z'))).toBe(false); // lørdag
    expect(await svc.runSundayFetch(new Date('2026-12-13T10:00:00Z'))).toBe(true); // søndag
    const week = await query(`SELECT to_char(menu_date, 'YYYY-MM-DD') AS d FROM menu_days ORDER BY menu_date`);
    expect(week.rows.map((r) => r.d)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']);
  });

  it('admin kan hente menuen igen; andre får 403', async () => {
    expect((await ctx.as(USERS.mette).post('/api/admin/menu/refresh').send({})).status).toBe(403);
    const res = await ctx.as(USERS.admin).post('/api/admin/menu/refresh').send({});
    expect(res.status).toBe(200);
    expect(res.body.thisWeek.days).toHaveLength(5);
    expect(res.body.nextWeek.days).toHaveLength(5);
  });
});

describe('HttpMenuSource', () => {
  it('læser { days: [...] } og frasorterer ugyldige rækker og datoer uden for ugen', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        days: [
          { date: '2026-12-14', title: ' Boller i karry ', description: 'Ris' },
          { date: '2026-12-21', title: 'Næste uge' },
          { date: 'mandag', title: 'Forkert dato' },
          { date: '2026-12-15' },
        ],
      }),
    }));
    const src = new HttpMenuSource({ url: 'https://menu.example/api/week', fetchImpl });
    expect(await src.fetchWeek('2026-12-14', '2026-12-20')).toEqual([{ date: '2026-12-14', title: 'Boller i karry', description: 'Ris' }]);
    expect(String(fetchImpl.mock.calls[0][0])).toBe('https://menu.example/api/week?from=2026-12-14&to=2026-12-20');
  });

  it('fejl fra API’et bliver til MenuSourceError', async () => {
    const src = new HttpMenuSource({ url: 'https://menu.example/api', fetchImpl: async () => ({ ok: false, status: 503 }) });
    await expect(src.fetchWeek('2026-12-14', '2026-12-20')).rejects.toBeInstanceOf(MenuSourceError);
  });
});
