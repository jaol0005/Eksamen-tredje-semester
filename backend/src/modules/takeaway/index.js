// Takeaway-modulet (fase 2). Bruger kernen (users, locations, catalog, payments) uden at ændre den.
import { Router } from 'express';
import { createTakeawayService } from './takeaway.service.js';
import { takeawayGuestRoutes } from './guest.routes.js';
import { takeawayStaffRoutes } from './staff.routes.js';
import { takeawayAdminRoutes } from './admin.routes.js';
import { startNotCollectedJob } from './expiry-job.js';

export function takeawayModule({ paymentService }) {
  const service = createTakeawayService({ paymentService });
  const routes = Router();
  routes.use(takeawayGuestRoutes(service));
  routes.use(takeawayStaffRoutes(service));
  return {
    service,
    routes,
    adminRoutes: takeawayAdminRoutes(),
    startJobs: () => startNotCollectedJob(service),
  };
}
