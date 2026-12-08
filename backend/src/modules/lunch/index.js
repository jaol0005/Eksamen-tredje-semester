// Frokost-modulet (fase 1). Bruger kernen gennem PaymentService, catalog og locations.
import { Router } from 'express';
import { createLunchService } from './lunch.service.js';
import { lunchGuestRoutes } from './guest.routes.js';

export function lunchModule({ paymentService }) {
  const service = createLunchService({ paymentService });
  return { service, routes: lunchGuestRoutes(service), adminRoutes: Router() };
}
