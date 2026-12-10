// Takeaway-modulet (fase 2): services, routere og jobs (FR-034, C8). app.js monterer routerne og
// server.js starter jobbene, uden at fase 1's routere ændres.
import { createTakeawayAdminRoutes } from './admin.routes.js';
import { createTakeawayAdminService } from './admin.service.js';
import { createTakeawayGuestRoutes } from './guest.routes.js';
import { createNotCollectedJob } from './not-collected-job.js';
import { createTakeawayStaffRoutes } from './staff.routes.js';
import { createTakeawayStaffService } from './staff.service.js';
import { createTakeawayService } from './takeaway.service.js';

/**
 * @param {{
 *   db: any, clock: { now(): Date }, config: any, logger?: any, auth: any,
 *   catalog: any, payments: any, gatewayRouter: any,
 * }} deps
 */
export function createTakeawayModule(deps) {
  const takeaway = createTakeawayService(deps);
  const staff = createTakeawayStaffService(deps);
  const admin = createTakeawayAdminService(deps);
  const routers = [
    createTakeawayGuestRoutes({ takeaway, auth: deps.auth }),
    createTakeawayStaffRoutes({ staff, auth: deps.auth }),
    createTakeawayAdminRoutes({ admin, auth: deps.auth }),
  ];
  const jobs = [createNotCollectedJob(deps)];
  return { takeaway, staff, admin, routers, jobs };
}
