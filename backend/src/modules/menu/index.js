// Menu-modulet: ugens menu til alle med login og "hent igen" til admin.
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { errors } from '../../middleware/errors.js';
import { addDaysToDate, danishDate } from '../../lib/time.js';
import { MenuSourceError } from '../../adapters/menu-source/MenuSource.js';
import { createMenuService, weekStart } from './menu.service.js';
import { startWeeklyMenuJob } from './job.js';

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Datoen skal have formatet ÅÅÅÅ-MM-DD');

export function menuModule({ menuSource }) {
  const service = createMenuService({ menuSource });

  const routes = Router();
  routes.get('/menu/week', authenticate, validate({ query: z.object({ date: dateString.optional() }).strict() }), async (req, res) =>
    res.json(await service.getWeek(req.valid.query.date ?? danishDate())),
  );

  // Monteres under /admin, som kræver rollen admin.
  const adminRoutes = Router();
  adminRoutes.post('/admin/menu/refresh', validate({ body: z.object({}).strict() }), async (req, res) => {
    const monday = weekStart(danishDate());
    try {
      await service.refreshWeek(monday);
      await service.refreshWeek(addDaysToDate(monday, 7));
    } catch (err) {
      if (err instanceof MenuSourceError) throw errors.badGateway('Menuen kunne ikke hentes fra menu-API’et. Prøv igen om lidt.');
      throw err;
    }
    res.json({ thisWeek: await service.getWeek(monday), nextWeek: await service.getWeek(addDaysToDate(monday, 7)) });
  });

  return { service, routes, adminRoutes, startJobs: () => startWeeklyMenuJob(service) };
}
