import { Router } from 'express';

export function lunchModule() {
  return { routes: Router(), adminRoutes: Router() };
}
